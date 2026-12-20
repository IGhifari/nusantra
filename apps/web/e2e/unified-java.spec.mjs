import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { API_BASE_URL, resetTestCommunityData } from './helpers/testEnv.mjs';

const SUPPORTED_REGION_CODES = ['jabodetabek', 'bandung_raya', 'semarang_raya', 'diy_solo', 'surabaya_raya', 'bali', 'sumbagsel', 'sumbar', 'riau', 'sumut', 'aceh', 'kalbar', 'kalteng', 'kaltim', 'kalsel', 'sulsel', 'sulut', 'sulteng', 'sultra', 'lombok', 'sumbawa', 'kaltara', 'jambi', 'timor', 'malut', 'maluku'];
const UNIFIED_REGIONS_PARAM = SUPPORTED_REGION_CODES.join(',');

async function setTheme(page, mode) {
  await page.evaluate((nextMode) => {
    localStorage.setItem('tc_theme', nextMode);
    document.documentElement.classList.toggle('dark', nextMode === 'dark');
    document.documentElement.dataset.themeMode = nextMode;
  }, mode);
}

async function expectNoA11yViolations(page, label) {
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

  const details = results.violations
    .map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.html).join(' | ')})`)
    .join('\n');

  expect(results.violations, `Pelanggaran a11y pada ${label}:\n${details}`).toEqual([]);
}

async function expectNoPageHorizontalOverflow(page, label) {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement;
    return el.scrollWidth - el.clientWidth;
  });
  expect(overflow, `Overflow horizontal pada ${label}: ${overflow}px`).toBe(0);
}

async function fetchUnifiedStopCount(request) {
  const res = await request.get(
    `${API_BASE_URL}/api/stops?regions=${UNIFIED_REGIONS_PARAM}&limit=5000`
  );
  expect(res.ok()).toBe(true);
  const json = await res.json();
  return json.count;
}

test.describe('Pencarian terpadu Jawa dan Bali tanpa RegionSwitcher', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('lima belas wilayah digabung dengan 28 filter moda dan URL wilayah lama dibersihkan', async ({
    page,
    request,
  }) => {
    const totalStops = await fetchUnifiedStopCount(request);
    expect(totalStops).toBe(3666);
    await page.goto('/');

    await expect(page.getByRole('group', { name: 'Pilih wilayah layanan' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Jabodetabek – Jawa Barat/ })).toHaveCount(0);
    await expect(page).not.toHaveURL(/[?&]region=/);
    await expect(
      page.getByRole('tab', { name: new RegExp(`Halte \\(${totalStops}\\)`) })
    ).toBeVisible();

    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(routeModeGroup.getByRole('button')).toHaveCount(31);
    for (const label of ['KRL', 'TJ', 'Whoosh', 'Trans Semarang', 'Trans Banyumas', 'Batik Solo', 'KA YIA', 'KA Lokal', 'Suroboyo Bus', 'Trans Jatim', 'TMD', 'Sarbagita', 'Bacitra', 'Banjarbakula', 'Trans Sulsel', 'Trans Manado', 'Trans Palu']) {
      await expect(routeModeGroup.getByRole('button', { name: label, exact: true })).toBeVisible();
    }

    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
    const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
    // The two additional controls are “Semua” and the report filter.
    await expect(exploreModeGroup.getByRole('button')).toHaveCount(33);
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Jateng' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Banyumas' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Metro Dewata' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Sarbagita' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Bacitra' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Banjarbakula' })).toBeVisible();
    for (const [label, count] of [['Suroboyo Bus', 46], ['Trans Jatim', 55], ['Trans Metro Dewata', 265], ['Trans Sarbagita', 29], ['Trans Metro Pekanbaru', 27], ['Bacitra Balikpapan', 21], ['Trans Banjarbakula', 6], ['Trans Sulsel', 11], ['Trans Manado', 9], ['Trans Palu', 4]]) {
      const button = exploreModeGroup.getByRole('button', { name: label, exact: true });
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('status').filter({ hasText: `${count} perhentian` })).toBeVisible();
      await expectNoPageHorizontalOverflow(page, label);
    }

    await page.goto('/?region=bandung_raya');
    await expect(page).not.toHaveURL(/[?&]region=/);
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();
  });

  test('ExplorePanel menampilkan 40 perhentian pertama dan tombol "Muat lebih banyak" menambah daftar', async ({
    page,
    request,
  }) => {
    const totalStops = await fetchUnifiedStopCount(request);
    expect(totalStops).toBeGreaterThan(80);

    await page.goto('/');
    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();

    const listItems = page.locator('main ul > li');
    await expect(listItems).toHaveCount(40);

    const loadMore = page.getByRole('button', { name: /Muat lebih banyak/ });
    await expect(loadMore).toBeVisible();
    await loadMore.click();
    await expect(listItems).toHaveCount(80);
  });

  test('Bali tersedia di pencarian dan jam berangkat memakai WITA', async ({ page, request }) => {
    const response = await request.get(`${API_BASE_URL}/api/stops?region=bali&limit=500`);
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    expect(stops).toHaveLength(299);
    const origin = stops.find((s) => s.mode === 'trans_metro_dewata' && s.name === 'Bandara Ngurah Rai');
    const destination = stops.find((s) => s.mode === 'trans_metro_dewata' && s.name === 'Sentral Parkir Monkey Forest');
    expect(origin).toBeTruthy();
    expect(destination).toBeTruthy();
    await page.goto(`/?from=${origin.id}&to=${destination.id}`);
    await expect(page.getByText('Waktu keberangkatan (WITA)')).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'Bali WITA');
  });

  test('feri dan bus menghubungkan Ketapang ke Ubung dengan jam tiba WITA', async ({ page, request }) => {
    const res = await request.get(`${API_BASE_URL}/api/stops?regions=surabaya_raya,bali&limit=500`);
    expect(res.ok()).toBe(true);
    const { stops } = await res.json();
    const byExternalId = new Map(stops.map((stop) => [stop.external_id, stop]));
    const from = byExternalId.get('sby:ka:PW15');
    const to = byExternalId.get('bali:bus:10595428184');
    expect(from).toBeTruthy();
    expect(to).toBeTruthy();
    const plan = await request.get(`${API_BASE_URL}/api/routes/plan?from=${from.id}&to=${to.id}&modes=ka_lokal,kapal_feri,bus_antarkota&depart_at=2026-12-10T08:00:00%2B07:00`);
    expect(plan.ok()).toBe(true);
    const body = await plan.json();
    expect(body.routes[0].fare_estimated).toBe(true);
    expect(body.routes[0].arrival_zone_label).toBe('WITA');
    expect(body.routes[0].legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode)).toEqual(['kapal_feri', 'bus_antarkota']);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/?from=${from.id}&to=${to.id}&modes=ka_lokal,kapal_feri,bus_antarkota&at=08:00`);
    await expect(page.getByText(/Tiba ~\d\d:\d\d WITA/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'rute feri 390px');
  });

  test('pencarian lintas Jawa menemukan perhentian dari beberapa wilayah dalam satu jaringan', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();

    const search = page.getByPlaceholder(/Cari stasiun atau halte/i);
    await search.fill('Padalarang');
    await expect(page.locator('main')).toContainText('Padalarang');

    await search.fill('Tawang');
    await expect(page.locator('main')).toContainText('Tawang');
  });

  test('rute lintas Jawa Manggarai -> Semarang Tawang ditemukan tanpa berpindah wilayah', async ({
    page,
  }) => {
    await page.goto('/');

    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await originInput.click();
    await originInput.fill('Manggarai');
    const originOption = page
      .getByRole('listbox', { name: /Stasiun atau halte asal/i })
      .getByRole('option')
      .filter({ hasText: /Manggarai/i })
      .first();
    await expect(originOption).toBeVisible();
    await originOption.click();

    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.click();
    await destInput.fill('Semarang Tawang');
    const destOption = page
      .getByRole('listbox', { name: /Stasiun atau halte tujuan/i })
      .getByRole('option')
      .filter({ hasText: /Semarang Tawang/i })
      .first();
    await expect(destOption).toBeVisible();
    await destOption.click();

    const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
    await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');

    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Semarang Tawang');
  });

  test('tidak ada overflow horizontal halaman pada tab Rute maupun Halte', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'tab Rute');

    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
    await expect(page.getByPlaceholder(/Cari stasiun atau halte/i)).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'tab Halte');
  });

  test('garis latar shaped tunggal tanpa fallback lurus pada koridor Jawa dan Bali', async ({ page, request }) => {
    const response = await request.get(`${API_BASE_URL}/api/routes/shapes`);
    expect(response.ok()).toBe(true);
    const { shapes } = await response.json();
    await page.goto('/');
    await expect(page.locator('.tc-route-shape-corridor').first()).toBeVisible();

    for (const routeId of new Set(shapes.map((shape) => shape.route_id))) {
      expect(await page.locator(`.tc-route-shape-route-${routeId}`).count(),
        `Rute ${routeId} tidak boleh menggambar kedua arah di latar`).toBeLessThanOrEqual(1);
    }
    for (const [mode, code] of [
      ['krl', 'B'], ['ka_lokal', 'LM'], ['mrt', 'M'],
      ['krl_diy', 'Y'], ['suroboyo_bus', 'SB-R1'],
      ['trans_semarang', 'TS-K1'], ['trans_metro_dewata', 'K4'],
    ]) {
      const sample = shapes.find((shape) => shape.mode === mode && shape.route_code === code);
      expect(sample, `Shape ${mode}/${code} tersedia`).toBeTruthy();
      await expect(page.locator(`.tc-route-shape-route-${sample.route_id}`)).toHaveCount(1);
    }
    await expect(page.locator('.tc-stop-corridor'),
      'Seluruh koridor latar hanya berasal dari route_shapes').toHaveCount(0);
    const idle = page.locator('.tc-route-shape-corridor').first();
    expect(Number(await idle.getAttribute('stroke-opacity'))).toBeCloseTo(0.31, 2);
    await setTheme(page, 'dark');
    expect(Number(await idle.getAttribute('stroke-opacity'))).toBeCloseTo(0.38, 2);
    await setTheme(page, 'light');
  });

  test('deep-link bus Surabaya menampilkan lencana koridor dan tarif Rp5.000', async ({ page, request }) => {
    const shapeRes = await request.get(`${API_BASE_URL}/api/routes/shapes`);
    expect(shapeRes.ok()).toBe(true);
    expect((await shapeRes.json()).shapes).toHaveLength(164);
    const res = await request.get(`${API_BASE_URL}/api/stops?region=surabaya_raya&limit=200`);
    expect(res.ok()).toBe(true);
    const { stops } = await res.json();
    const byCode = new Map(stops.map((stop) => [stop.code, stop]));
    const trips = [
      { from: 'SB-11126772859', to: 'SB-10794188297', mode: 'suroboyo_bus', label: 'Suroboyo Bus R1', color: 'rgb(150, 46, 54)', code: 'sb-r1' },
      { from: 'TJ-10965719738', to: 'TJ-10841176385', mode: 'trans_jatim', label: 'Trans Jatim K1', color: 'rgb(54, 91, 18)', code: 'tj-k1' },
    ];
    for (const trip of trips) {
      await page.goto(`/?from=${byCode.get(trip.from).id}&to=${byCode.get(trip.to).id}&modes=${trip.mode}&at=08:00`);
      const route = page.getByRole('article', { name: /Rute aktif/ });
      await expect(route.getByText(trip.label, { exact: true })).toHaveCSS('background-color', trip.color);
      await expect(route.getByText('Rp5.000', { exact: true })).toBeVisible();
      await expect(page.locator('.tc-route-shape-leg').first()).toBeVisible();
      await expect(page.locator(`.tc-route-shape-corridor-${trip.code}`).first()).toBeVisible();
      expect(Number(await page.locator('.tc-route-shape-corridor').first()
        .getAttribute('stroke-opacity'))).toBeCloseTo(0.13, 2);
      expect(Number(await page.locator('.tc-route-shape-leg').first()
        .getAttribute('stroke-opacity'))).toBe(1);
      await expectNoPageHorizontalOverflow(page, trip.label);
    }
  });

  test('deep-link Batara Kresna memakai jadwal per KA dan tarif Rp4.000', async ({ page, request }) => {
    const res = await request.get(`${API_BASE_URL}/api/stops?region=diy_solo&mode=ka_lokal&limit=100`);
    expect(res.ok()).toBe(true);
    const { stops } = await res.json();
    const terminal = stops.find((stop) => stop.code === 'WNG');
    const purwosari = stops.find((stop) => stop.code === 'PWS');
    expect(terminal?.name).toBe('Wonogiri');
    expect(purwosari?.name).toBe('Purwosari');

    await page.goto(`/?from=${terminal.id}&to=${purwosari.id}&modes=ka_lokal&at=17:55`);
    const route = page.getByRole('article', { name: /Rute aktif/ });
    await expect(route.getByText('KA Batara Kresna', { exact: true }).first()).toBeVisible();
    await expect(route.getByText('Rp4.000', { exact: true })).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'Batara Kresna');
  });

  test('deep-link Purwojaya menuju Cilacap menampilkan tarif komersial belum tersedia', async ({ page, request }) => {
    const [jabarRes, jatengRes] = await Promise.all([
      request.get(`${API_BASE_URL}/api/stops?region=bandung_raya&mode=ka_lokal&limit=1000`),
      request.get(`${API_BASE_URL}/api/stops?region=semarang_raya&mode=ka_lokal&limit=500`),
    ]);
    expect(jabarRes.ok()).toBe(true);
    expect(jatengRes.ok()).toBe(true);
    const gambir = (await jabarRes.json()).stops.find((stop) => stop.name === 'Gambir');
    const cilacap = (await jatengRes.json()).stops.find((stop) => stop.name === 'Cilacap');
    expect(gambir?.id).toBeTruthy();
    expect(cilacap?.id).toBeTruthy();

    await page.goto(`/?from=${gambir.id}&to=${cilacap.id}&modes=ka_lokal&at=20:35`);
    const route = page.getByRole('article', { name: /Rute aktif/ });
    await expect(route.getByText('KA Purwojaya', { exact: true }).first()).toBeVisible();
    await expect(route.getByText('Tarif belum tersedia').first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'Purwojaya Cilacap');
  });

  for (const theme of ['light', 'dark']) {
    test(`Sumbar dan TMP tersedia pada mobile 390px (tema ${theme})`, async ({ page, request }) => {
      const response = await request.get(`${API_BASE_URL}/api/stops?regions=sumbar,riau&limit=5000`);
      expect(response.ok()).toBe(true);
      const { stops } = await response.json();
      expect(stops).toHaveLength(50);
      const byExternal = new Map(stops.map((stop) => [stop.external_id, stop]));
      const padang = byExternal.get('sumbar:ka:PD');
      const pandau = byExternal.get('riau:tmp:12799691487');
      const ramayana = byExternal.get('riau:tmp:12372750877');
      const isolated = await request.get(`${API_BASE_URL}/api/routes/plan?from=${padang.id}&to=${pandau.id}`);
      expect(isolated.status()).toBe(400);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/?from=${pandau.id}&to=${ramayana.id}&modes=trans_metro_pekanbaru&at=08:00`);
      await setTheme(page, theme);
      const route = page.getByRole('article', { name: /Rute aktif/ });
      await expect(route.getByText('TMP K1 (Pandau - Ramayana STC)', { exact: true }).first()).toBeVisible();
      await expect(route.getByText('Rp4.000', { exact: true })).toBeVisible();
      await expectNoPageHorizontalOverflow(page, `TMP ${theme}`);
      await expectNoA11yViolations(page, `TMP ${theme}`);

      const pauh = byExternal.get('sumbar:ka:IMA');
      const naras = byExternal.get('sumbar:ka:NRS');
      await page.goto(`/?from=${pauh.id}&to=${naras.id}&modes=ka_lokal&at=08:39`);
      await expect(page.getByRole('article', { name: /Rute aktif/ }).getByText('Rp5.000', { exact: true })).toBeVisible();
      await expectNoPageHorizontalOverflow(page, `Pariaman ${theme}`);
    });

    test(`audit Axe WCAG 2A/2AA jaringan terpadu (tema ${theme})`, async ({ page }) => {
      await page.goto('/');
      await setTheme(page, theme);
      const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
      const suroboyo = routeModeGroup.getByRole('button', { name: 'Suroboyo Bus', exact: true });
      const jatim = routeModeGroup.getByRole('button', { name: 'Trans Jatim', exact: true });
      await expect(suroboyo).toHaveAttribute('aria-pressed', 'true');
      await expect(jatim).toHaveAttribute('aria-pressed', 'true');
      await expect(suroboyo).toHaveCSS('background-color', 'rgb(150, 46, 54)');
      await expect(jatim).toHaveCSS('background-color', 'rgb(54, 91, 18)');
      await jatim.scrollIntoViewIfNeeded();
      await expectNoA11yViolations(page, `tab Rute ${theme}`);
      await expectNoPageHorizontalOverflow(page, `tab Rute ${theme}`);

      await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
      await expect(page.getByPlaceholder(/Cari stasiun atau halte/i)).toBeVisible();
      const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
      await exploreModeGroup.getByRole('button', { name: 'Trans Jatim', exact: true }).click();
      await expectNoA11yViolations(page, `tab Halte ${theme}`);
      await expectNoPageHorizontalOverflow(page, `tab Halte ${theme}`);
    });
  }
});

for (const [region, zone, offset] of [['jabodetabek','WIB','+07:00'], ['sulut','WITA','+08:00'], ['sulteng','WITA','+08:00'], ['kalsel','WITA','+08:00'], ['lombok','WITA','+08:00'], ['timor','WITA','+08:00']]) {
  test('departure controls and API timezone follow '+region+' metadata', async ({ page, request }) => {
    const response = await request.get(API_BASE_URL+'/api/stops?region='+region+'&limit=500');
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    expect(stops.length).toBeGreaterThan(1);
    const planned = page.waitForResponse(r => r.url().includes('/api/routes/plan?') && new URL(r.url()).searchParams.get('depart_at') === '08:00');
    await page.goto('/?from='+stops[0].id+'&to='+stops[1].id+'&at=08:00');
    const api = await planned;
    expect(api.ok()).toBe(true);
    const data = await api.json();
    expect(data.depart_at.endsWith('T08:00:00'+offset)).toBe(true);
    expect(data.depart_zone_label).toBe(zone);
    await expect(page.getByText('Waktu keberangkatan ('+zone+')')).toBeVisible();
    await expect(page.getByLabel('Jam keberangkatan ('+zone+')', { exact: true })).toHaveValue('08:00');
    await expectNoPageHorizontalOverflow(page, region+' departure');
  });
}

test('Sultra ports explain deferred ferry schedules without suggesting departures', async ({ page, request }) => {
  const response = await request.get(API_BASE_URL+'/api/stops?region=sultra&limit=100');
  const { stops } = await response.json();
  expect(stops).toHaveLength(4);
  const a = stops.find(s => s.external_id === 'sultra:feri:torobulu') || stops.find(s => s.name.includes('Torobulu'));
  const b = stops.find(s => s.external_id === 'sultra:feri:tampo') || stops.find(s => s.name.includes('Tampo'));
  await page.goto('/?from='+a.id+'&to='+b.id+'&at=22:00');
  await expect(page.getByText('Belum ada layanan beroperasi')).toBeVisible();
  await expect(page.getByText(/Jadwal feri belum terverifikasi/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Coba jam/ })).toHaveCount(0);
});

test('limited Kalimantan inventory explains unavailable boarding in both directions', async ({ page, request }) => {
  for (const [region, mode, name, reference] of [
    ['kalsel', 'trans_banjarbakula', 'Bandara Syamsudin Noor', 'Terminal Gambut Barakat KM17'],
    ['kalsel', 'trans_banjarbakula', 'Simpang Empat Banjarbaru', 'Terminal Gambut Barakat KM17'],
    ['kaltim', 'bacitra', 'Melawai Balikpapan', 'Pelabuhan Semayang'],
  ]) {
    const findStop = async (q) => {
      const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region, mode, q }));
      expect(response.ok()).toBe(true);
      const { stops } = await response.json();
      const stop = stops.find(s => s.name === q);
      expect(stop).toBeTruthy();
      return stop;
    };
    const a = await findStop(name);
    const b = await findStop(reference);
    for (const [from, to] of [[a, b], [b, a]]) {
      const planned = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(from.id)
          && url.searchParams.get('to') === String(to.id);
      });
      await page.goto('/?' + new URLSearchParams({ from: from.id, to: to.id, at: '09:00' }));
      const response = await planned;
      expect(response.ok()).toBe(true);
      const data = await response.json();
      expect(data.routes).toEqual([]);
      expect(data.next_service_at).toBeNull();
      expect(data.service_notice).toContain('belum terverifikasi');
      expect(data.depart_zone_label).toBe('WITA');
      await expect(page.getByText(data.service_notice, { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: /Coba jam/ })).toHaveCount(0);
      await expectNoPageHorizontalOverflow(page, name);
    }
  }
});

test('Kalbar DAMRI Pontianak to Singkawang plans WIB schedule, unavailable fare, missed-service notice, and deferred reverse', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'kalbar', mode: 'damri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const ambawang = await findStop('ALBN Sei Ambawang (DAMRI)');
  const singkawang = await findStop('DAMRI Singkawang Grand Mall');

  // Active outbound 07:30 WIB -> DM-PNK-SKW (240m ride, fare_unavailable)
  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(ambawang.id)
      && url.searchParams.get('to') === String(singkawang.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: ambawang.id, to: singkawang.id, at: '07:30' }));
  const outRes = await planned;
  expect(outRes.ok()).toBe(true);
  const outData = await outRes.json();
  expect(outData.depart_zone_label).toBe('WIB');
  expect(outData.routes.length).toBeGreaterThanOrEqual(1);
  expect(outData.routes[0].legs[0].route_code).toBe('DM-PNK-SKW');
  expect(outData.routes[0].legs[0].est_ride_minutes).toBe(240);
  expect(outData.routes[0].fare_unavailable).toBe(true);
  await expect(page.getByText('DM-PNK-SKW').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'kalbar-damri-outbound');

  // Missed 08:05 WIB -> provisional next_service_at 08:00
  const missedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(ambawang.id)
      && url.searchParams.get('to') === String(singkawang.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: ambawang.id, to: singkawang.id, at: '08:05' }));
  const missedData = await (await missedWait).json();
  expect(missedData.routes).toEqual([]);
  expect(missedData.next_service_at).toBe('08:00');
  await expect(page.getByRole('button', { name: /Coba jam 08:00/ })).toBeVisible();

  // Deferred reverse Singkawang -> Ambawang
  const revWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(singkawang.id)
      && url.searchParams.get('to') === String(ambawang.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: singkawang.id, to: ambawang.id, at: '07:30' }));
  const revData = await (await revWait).json();
  expect(revData.routes).toEqual([]);
});

test('Kalteng DAMRI Palangka Raya to Pangkalan Bun plans WIB schedule, unavailable fare, and missed-service notice', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'kalteng', mode: 'damri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const wagara = await findStop('Terminal Tipe A W.A. Gara');
  const pkb = await findStop('Terminal Natai Suka Pangkalan Bun (DAMRI)');

  // Outbound 07:30 WIB -> DM-PR-PKB (630m ride, fare_unavailable)
  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(wagara.id)
      && url.searchParams.get('to') === String(pkb.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: wagara.id, to: pkb.id, at: '07:30' }));
  const outRes = await planned;
  expect(outRes.ok()).toBe(true);
  const outData = await outRes.json();
  expect(outData.depart_zone_label).toBe('WIB');
  expect(outData.routes.length).toBeGreaterThanOrEqual(1);
  expect(outData.routes[0].legs[0].route_code).toBe('DM-PR-PKB');
  expect(outData.routes[0].legs[0].est_ride_minutes).toBe(630);
  expect(outData.routes[0].fare_unavailable).toBe(true);
  await expect(page.getByText('DM-PR-PKB').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'kalteng-damri-outbound');

  // Missed 20:05 WIB -> provisional next_service_at 08:00
  const missedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(wagara.id)
      && url.searchParams.get('to') === String(pkb.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: wagara.id, to: pkb.id, at: '20:05' }));
  const missedData = await (await missedWait).json();
  expect(missedData.routes).toEqual([]);
  expect(missedData.next_service_at).toBe('08:00');
  await expect(page.getByRole('button', { name: /Coba jam 08:00/ })).toBeVisible();
});

test('Kalsel Airport DAMRI plans WITA schedule, Rp75.000 estimated fare, and missed-service notice', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'kalsel', mode: 'damri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const airport = await findStop('Bandara Syamsudin Noor (DAMRI)');
  const siring = await findStop('Siring Km 0 Banjarmasin (DAMRI)');

  // Outbound 09:00 WITA -> DM-BDJ (09:30 departure, 60m ride, Rp75.000 estimated)
  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(airport.id)
      && url.searchParams.get('to') === String(siring.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: airport.id, to: siring.id, at: '09:00' }));
  const outRes = await planned;
  expect(outRes.ok()).toBe(true);
  const outData = await outRes.json();
  expect(outData.depart_zone_label).toBe('WITA');
  expect(outData.routes.length).toBeGreaterThanOrEqual(1);
  expect(outData.routes[0].legs[0].route_code).toBe('DM-BDJ');
  expect(outData.routes[0].total_est_fare_idr).toBe(75000);
  await expect(page.getByText('DM-BDJ').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'kalsel-airport-damri');

  // Missed 19:05 WITA -> provisional next_service_at 09:30
  const missedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(airport.id)
      && url.searchParams.get('to') === String(siring.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: airport.id, to: siring.id, at: '19:05' }));
  const missedData = await (await missedWait).json();
  expect(missedData.routes).toEqual([]);
  expect(missedData.next_service_at).toBe('09:30');
  await expect(page.getByRole('button', { name: /Coba jam 09:30/ })).toBeVisible();
});

test('Kaltim ASDP Kariangau to Penajam ferry plans 24h WITA service and Rp19.600 estimated foot-passenger fare', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'kaltim', mode: 'kapal_feri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const kariangau = await findStop('Pelabuhan Ferry Kariangau (ASDP)');
  const penajam = await findStop('Pelabuhan Ferry Penajam (ASDP)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(kariangau.id)
      && url.searchParams.get('to') === String(penajam.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: kariangau.id, to: penajam.id, at: '23:30' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WITA');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('FERI-KPN');
  expect(data.routes[0].legs[0].est_ride_minutes).toBe(60);
  expect(data.routes[0].total_est_fare_idr).toBe(19600);
  await expect(page.getByText('FERI-KPN').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'kaltim-ferry-kariangau-penajam');
});

test('Kaltara Tarakan to Tanjung Selor speedboat plans daytime WITA service, Rp145.000 fare, and after-hours notice', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'kaltara', mode: 'kapal_feri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const tarakan = await findStop('Pelabuhan Tengkayu I / SDF Tarakan (Speedboat)');
  const tanjungSelor = await findStop('Pelabuhan Kayan II Tanjung Selor (Speedboat)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(tarakan.id)
      && url.searchParams.get('to') === String(tanjungSelor.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: tarakan.id, to: tanjungSelor.id, at: '09:00' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WITA');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('SB-TRK-TJS');
  expect(data.routes[0].legs[0].est_ride_minutes).toBe(80);
  expect(data.routes[0].total_est_fare_idr).toBe(145000);
  await expect(page.getByText(/145\.000/).first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'kaltara-speedboat');

  // Near-closing boundary 16:00 WITA (16:00 + 15m est wait = 16:15 > 16:10 close) -> provisional next_service_at 07:00
  const afterWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(tarakan.id)
      && url.searchParams.get('to') === String(tanjungSelor.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: tarakan.id, to: tanjungSelor.id, at: '16:00' }));
  const afterData = await (await afterWait).json();
  expect(afterData.routes).toEqual([]);
  expect(afterData.next_service_at).toBe('07:00');
  await expect(page.getByRole('button', { name: /Coba jam 07:00/ })).toBeVisible();
});

test('Kalimantan interregional DAMRI Gambut to Batu Ampar plans cross-province WITA journey and Rp310.000 fare', async ({ page, request }) => {
  const findStop = async (region, q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region, q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const gambut = await findStop('kalsel', 'DAMRI Gambut Barakat');
  const batuAmpar = await findStop('kaltim', 'Terminal Batu Ampar');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(gambut.id)
      && url.searchParams.get('to') === String(batuAmpar.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: gambut.id, to: batuAmpar.id, at: '09:30' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WITA');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('DM-BJM-BPN');
  expect(data.routes[0].total_est_fare_idr).toBe(310000);
  await expect(page.getByText('DM-BJM-BPN').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'kalimantan-interregional-bjm-bpn');
});

test('Jambi DAMRI Palembang to Alam Barajo plans overnight WIB journey, Rp150.000 fare, and deferred reverse', async ({ page, request }) => {
  const findStop = async (region, q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region, mode: 'damri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const palembang = await findStop('sumbagsel', 'Pool DAMRI KM 9 / Alang-Alang Lebar Palembang');
  const jambi = await findStop('jambi', 'Terminal Alam Barajo Jambi (DAMRI)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(palembang.id)
      && url.searchParams.get('to') === String(jambi.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: palembang.id, to: jambi.id, at: '19:30' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIB');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('DM-PLM-JMB');
  expect(data.routes[0].total_est_fare_idr).toBe(150000);
  await expect(page.getByText('DM-PLM-JMB').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'jambi-damri-palembang');

  // Deferred reverse Jambi -> Palembang
  const revWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(jambi.id)
      && url.searchParams.get('to') === String(palembang.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: jambi.id, to: palembang.id, at: '19:30' }));
  const revData = await (await revWait).json();
  expect(revData.routes).toEqual([]);
});

test('Lampung Airport Shuttle plans WIB journey, Rp25.000 fare, and after-closing notice', async ({ page, request }) => {
  const findStop = async (mode, q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'sumbagsel', mode, q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const airport = await findStop('bus_antarkota', 'Bandara Radin Inten II (Bus Bandara)');
  const tkg = await findStop('damri', 'Pool DAMRI Tanjung Karang (Jl. Kota Raja)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(airport.id)
      && url.searchParams.get('to') === String(tkg.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: airport.id, to: tkg.id, at: '09:00' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIB');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('TLP-TKG');
  expect(data.routes[0].total_est_fare_idr).toBe(25000);
  await expect(page.getByText(/25\.000/).first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'lampung-airport-shuttle');

  // Near-closing 20:40 WIB (20:40 + 30m wait = 21:10 > 21:00 close) -> next_service_at 04:30
  const closedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(airport.id)
      && url.searchParams.get('to') === String(tkg.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: airport.id, to: tkg.id, at: '20:40' }));
  const closedData = await (await closedWait).json();
  expect(closedData.routes).toEqual([]);
  expect(closedData.next_service_at).toBe('04:30');
});

test('Aceh Trans Koetaradja 2A plans WIB airport journey, Rp0 subsidized fare, and after-closing notice', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'aceh', mode: 'bus_antarkota', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const city = await findStop('Pusat Kota / Masjid Raya Baiturrahman (Trans Koetaradja)');
  const sim = await findStop('Bandara Sultan Iskandar Muda (Trans Koetaradja)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(city.id)
      && url.searchParams.get('to') === String(sim.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: city.id, to: sim.id, at: '09:00' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIB');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('TKR-2A');
  expect(data.routes[0].total_est_fare_idr).toBe(0);
  expect(data.routes[0].fare_unavailable).toBeFalsy();
  await expectNoPageHorizontalOverflow(page, 'aceh-airport-shuttle');

  // Near-closing 17:50 WIB (17:50 + 15m wait = 18:05 > 18:00 close) -> next_service_at 06:00
  const closedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(city.id)
      && url.searchParams.get('to') === String(sim.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: city.id, to: sim.id, at: '17:50' }));
  const closedData = await (await closedWait).json();
  expect(closedData.routes).toEqual([]);
  expect(closedData.next_service_at).toBe('06:00');
});

test('Sumbar DAMRI BIM to Bukittinggi plans WIB journey, Rp25.000 fare, and missed-service notice', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'sumbar', mode: 'damri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const bim = await findStop('Bandara Internasional Minangkabau (DAMRI)');
  const bkt = await findStop('Bukittinggi Jam Gadang / Lapangan Kantin (DAMRI)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(bim.id)
      && url.searchParams.get('to') === String(bkt.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: bim.id, to: bkt.id, at: '08:30' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIB');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('DM-BIM-BKT');
  expect(data.routes[0].total_est_fare_idr).toBe(25000);
  await expect(page.getByText('DM-BIM-BKT').first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'sumbar-damri-bim-bukittinggi');

  // Missed 09:05 WIB -> next_service_at 09:00
  const missedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(bim.id)
      && url.searchParams.get('to') === String(bkt.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: bim.id, to: bkt.id, at: '09:05' }));
  const missedData = await (await missedWait).json();
  expect(missedData.routes).toEqual([]);
  expect(missedData.next_service_at).toBe('09:00');
});

test('Sumut DAMRI KNO to Plaza Medan Fair plans WIB journey, Rp40.000 fare, and after-closing notice', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'sumut', mode: 'damri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const kno = await findStop('Bandara Internasional Kualanamu (DAMRI)');
  const pmf = await findStop('Plaza Medan Fair (DAMRI)');

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(kno.id)
      && url.searchParams.get('to') === String(pmf.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: kno.id, to: pmf.id, at: '07:30' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIB');
  expect(data.routes.length).toBeGreaterThanOrEqual(1);
  expect(data.routes[0].legs[0].route_code).toBe('DM-KNO-PMF');
  expect(data.routes[0].total_est_fare_idr).toBe(40000);
  await expect(page.getByText('DM-KNO-PMF').first()).toBeVisible();
  await expect(page.getByText('24.2 km', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/estimasi garis lurus/).first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'sumut-damri-kno-pmf');

  const midnight = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(kno.id)
      && url.searchParams.get('to') === String(pmf.id) && url.searchParams.get('depart_at')?.includes('23:59');
  });
  await page.goto('/?' + new URLSearchParams({ from: kno.id, to: pmf.id, at: '23:59' }));
  const late = await (await midnight).json();
  expect(late.routes).toEqual([]);
  expect(late.next_service_at).toBe('08:00');
  await expect(page.getByText(/08:00 WIB/).first()).toBeVisible();

  // Reverse after 19:00 WIB closing -> next_service_at 04:00
  const closedWait = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(pmf.id)
      && url.searchParams.get('to') === String(kno.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: pmf.id, to: kno.id, at: '19:30' }));
  const closedData = await (await closedWait).json();
  expect(closedData.routes).toEqual([]);
  expect(closedData.next_service_at).toBe('04:00');
});

test('North Maluku KM Express Cantika 08 plans WIT journey, Rp65.000 estimated fare, warning, and Fri-Sun exclusion', async ({ page, request }) => {
  const regionsRes = await request.get(API_BASE_URL + '/api/regions');
  expect(regionsRes.ok()).toBe(true);
  const { regions } = await regionsRes.json();
  const malut = regions.find(r => r.code === 'malut');
  expect(malut).toBeTruthy();
  expect(malut.timezone).toBe('Asia/Jayapura');
  expect(malut.coverage.classification).toBe('partial_network');

  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'malut', mode: 'kapal_feri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const ay = await findStop('Pelabuhan Ahmad Yani (Ternate)');
  const gr = await findStop('Pelabuhan Guraping (Sofifi)');

  // Use deterministic Monday 2026-12-21 06:30 WIT against the live backend regardless of host weekday
  await page.route('**/api/routes/plan*', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('from') === String(ay.id) && url.searchParams.get('to') === String(gr.id)) {
      url.searchParams.set('depart_at', '2026-12-21T06:30:00+09:00');
      await route.continue({ url: url.toString() });
      return;
    }
    await route.continue();
  });

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(ay.id)
      && url.searchParams.get('to') === String(gr.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: ay.id, to: gr.id, at: '06:30' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIT');
  expect(data.routes).toHaveLength(1);
  expect(data.routes[0].total_est_fare_idr).toBe(65000);
  expect(data.routes[0].fare_estimated).toBe(true);
  expect(data.routes[0].arrival_zone_label).toBe('WIT');
  await expect(page.getByText('EC08-TTE-SOF').first()).toBeVisible();
  await expect(page.getByText(/WIT/).first()).toBeVisible();
  await expect(page.getByText(/65\.000/).first()).toBeVisible();
  await expect(page.getByText(/Februari 2026/).first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'malut-cantika-08');

  // Verify Friday exclusion directly via API
  const friRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
    from: ay.id, to: gr.id, depart_at: '2026-12-25T06:30:00+09:00',
  }));
  expect(friRes.ok()).toBe(true);
  const friData = await friRes.json();
  expect(friData.routes).toEqual([]);
  expect(friData.next_service_at).toBe('07:00');
  expect(friData.depart_zone_label).toBe('WIT');
});

test('Maluku ASDP Hunimua to Waipirit plans WIT ferry, Rp27.500 estimated fare, daily regular window, and blocks unverified overnight hours', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'maluku', mode: 'kapal_feri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const hunimua = await findStop('Pelabuhan Penyeberangan Hunimua (Liang)');
  const waipirit = await findStop('Pelabuhan Penyeberangan Waipirit');

  // Use deterministic weekday Monday 2026-12-21 08:00 WIT against the live backend
  await page.route('**/api/routes/plan*', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('from') === String(hunimua.id) && url.searchParams.get('to') === String(waipirit.id)) {
      url.searchParams.set('depart_at', '2026-12-21T08:00:00+09:00');
      await route.continue({ url: url.toString() });
      return;
    }
    await route.continue();
  });

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(hunimua.id)
      && url.searchParams.get('to') === String(waipirit.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: hunimua.id, to: waipirit.id, at: '08:00' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIT');
  expect(data.routes).toHaveLength(1);
  expect(data.routes[0].total_est_fare_idr).toBe(27500);
  expect(data.routes[0].fare_estimated).toBe(true);
  expect(data.routes[0].arrival_zone_label).toBe('WIT');
  await expect(page.getByText('FERI-HW').first()).toBeVisible();
  await expect(page.getByText(/WIT/).first()).toBeVisible();
  await expect(page.getByText(/27\.500/).first()).toBeVisible();
  await expect(page.getByText(/Ferizy/).first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'maluku-hunimua-waipirit');

  // Verify after-closing (21:00 WIT) & unverified overnight (Sat 02:00 WIT) blocked, while weekend daytime (Sat 10:00 WIT) operates
  const lateWeekday = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
    from: hunimua.id, to: waipirit.id, depart_at: '2026-12-21T21:00:00+09:00',
  }));
  expect((await lateWeekday.json()).routes).toEqual([]);

  const satNight = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
    from: hunimua.id, to: waipirit.id, depart_at: '2026-12-26T02:00:00+09:00',
  }));
  const satNightData = await satNight.json();
  expect(satNightData.routes).toEqual([]);
  expect(satNightData.next_service_at).toBe('05:30');

  const satDay = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
    from: hunimua.id, to: waipirit.id, depart_at: '2026-12-26T10:00:00+09:00',
  }));
  const satDayData = await satDay.json();
  expect(satDayData.routes).toHaveLength(1);
  expect(satDayData.routes[0].total_est_fare_idr).toBe(27500);
});

test('North Maluku KM Express Cantika 08 Ternate to Jailolo plans Fri-Sun WIT journey, Rp100.000 estimated fare, and excludes Mon-Thu', async ({ page, request }) => {
  const findStop = async (q) => {
    const response = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ region: 'malut', mode: 'kapal_feri', q }));
    expect(response.ok()).toBe(true);
    const { stops } = await response.json();
    const stop = stops.find(s => s.name === q);
    expect(stop).toBeTruthy();
    return stop;
  };
  const ahmadYani = await findStop('Pelabuhan Ahmad Yani (Ternate)');
  const jailolo = await findStop('Pelabuhan Jailolo');

  // Use deterministic Friday 2026-12-25 07:45 WIT against the live backend
  await page.route('**/api/routes/plan*', async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('from') === String(ahmadYani.id) && url.searchParams.get('to') === String(jailolo.id)) {
      url.searchParams.set('depart_at', '2026-12-25T07:45:00+09:00');
      await route.continue({ url: url.toString() });
      return;
    }
    await route.continue();
  });

  const planned = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/routes/plan' && url.searchParams.get('from') === String(ahmadYani.id)
      && url.searchParams.get('to') === String(jailolo.id);
  });
  await page.goto('/?' + new URLSearchParams({ from: ahmadYani.id, to: jailolo.id, at: '07:45' }));
  const res = await planned;
  expect(res.ok()).toBe(true);
  const data = await res.json();
  expect(data.depart_zone_label).toBe('WIT');
  expect(data.routes).toHaveLength(1);
  expect(data.routes[0].total_est_fare_idr).toBe(100000);
  expect(data.routes[0].fare_estimated).toBe(true);
  expect(data.routes[0].est_arrival_local).toBe('08:55');
  expect(data.routes[0].arrival_zone_label).toBe('WIT');
  await expect(page.getByText('EC08-TTE-JLO').first()).toBeVisible();
  await expect(page.getByText(/WIT/).first()).toBeVisible();
  await expect(page.getByText(/100\.000/).first()).toBeVisible();
  await expectNoPageHorizontalOverflow(page, 'malut-cantika-08-jailolo');

  // Verify Monday exclusion (vessel serves Sofifi Mon-Thu) via live API
  const monExcluded = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
    from: ahmadYani.id, to: jailolo.id, depart_at: '2026-12-21T07:30:00+09:00',
  }));
  const monData = await monExcluded.json();
  expect(monData.routes).toEqual([]);
  expect(monData.next_service_at).toBe('08:00');
  expect(monData.depart_zone_label).toBe('WIT');
});
