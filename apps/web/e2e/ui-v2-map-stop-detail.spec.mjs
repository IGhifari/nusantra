import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { API_BASE_URL, findStopsByHelper, resetTestCommunityData } from './helpers/testEnv.mjs';

test.describe('UI-V2.6 Map, Stop Discovery, SummaryCard & Dedicated Stop Detail', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test.afterEach(async () => {
    await resetTestCommunityData();
  });

  test('single Leaflet instance, accessible map controls, cluster zoom, Explore sync, SummaryCard origin/dest & network parity', async ({
    page,
    request,
    isMobile,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    const planRequests = [];
    const fullStopRequests = [];
    page.on('request', (req) => {
      const url = new URL(req.url());
      if (url.pathname === '/api/routes/plan') planRequests.push(req.url());
      if (
        url.pathname === '/api/stops' &&
        !url.searchParams.has('bbox') &&
        !url.searchParams.has('q') &&
        !url.searchParams.has('mode') &&
        !url.searchParams.has('has_reports')
      ) {
        fullStopRequests.push(req.url());
      }
    });

    await page.goto('/');
    await expect(page.locator('.leaflet-container')).toHaveCount(1);
    await expect(page.locator('.leaflet-control-attribution')).toBeVisible();

    // Accessible map controls work without creating extra Leaflet instances or full national downloads
    const initialFullCount = fullStopRequests.length;
    await page.getByRole('button', { name: 'Perbesar peta' }).click();
    await page.getByRole('button', { name: 'Perkecil peta' }).click();
    await page.getByRole('button', { name: 'Pusatkan peta' }).click();
    await expect(page.locator('.leaflet-container')).toHaveCount(1);
    expect(fullStopRequests.length).toBe(initialFullCount);

    // Click a visible cluster badge (collapse sheet to peek on mobile first so map clusters are unobstructed)
    if (isMobile) {
      const toPeek = page.getByRole('button', { name: 'Perkecil panel ke tampilan peta' });
      if (await toPeek.isVisible()) await toPeek.click();
    }
    const visibleCluster = await page.evaluate(() => {
      const sheet = document.querySelector('main#main-content');
      const sheetTop = sheet ? sheet.getBoundingClientRect().top : window.innerHeight;
      const nodes = Array.from(document.querySelectorAll('.tc-cluster-icon'));
      for (let i = 0; i < nodes.length; i++) {
        const r = nodes[i].getBoundingClientRect();
        if (r.width > 0 && r.top > 70 && r.bottom < sheetTop - 8 && r.left > 8 && r.right < window.innerWidth - 70) {
          return i;
        }
      }
      return -1;
    });
    if (visibleCluster >= 0) {
      await page.locator('.tc-cluster-icon').nth(visibleCluster).click();
      await expect(page.locator('.leaflet-container')).toHaveCount(1);
    }

    // ExplorePanel search -> select Manggarai -> SummaryCard renders (desktop section / mobile dialog)
    await page.getByRole('button', { name: 'Cari stasiun atau halte', exact: true }).click();
    const searchInput = page.getByPlaceholder(/Cari stasiun atau halte/i);
    await expect(searchInput).toBeVisible();
    await searchInput.fill('Manggarai');
    const manggaraiBtn = page
      .locator('main ul[aria-label="Daftar stasiun dan halte"] li button')
      .filter({ hasText: manggarai.name })
      .first();
    await expect(manggaraiBtn).toBeVisible({ timeout: 10000 });
    await manggaraiBtn.click();

    if (isMobile) {
      const dialog = page.getByRole('dialog', { name: new RegExp(`Ringkasan ${manggarai.name}`) });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Belum ada laporan aktif')).toBeVisible();
      // Escape dismisses mobile SummaryCard dialog cleanly
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      // Re-select and set as origin from mobile dialog
      await manggaraiBtn.click();
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Jadikan asal' }).click();
      await expect(dialog).toBeHidden();
    } else {
      const summary = page.getByRole('region', { name: 'Ringkasan perhentian aktif' });
      await expect(summary).toBeVisible();
      await expect(summary.getByText('Belum ada laporan aktif')).toBeVisible();
      await summary.getByRole('button', { name: 'Jadikan asal' }).click();
      await expect(summary).toBeHidden();
    }

    // Planner now switched back to Route tab with Manggarai set as origin and 0 premature route plan calls
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).toHaveValue(
      new RegExp(manggarai.name),
    );
    expect(planRequests.length).toBe(0);

    // Mobile full-sheet state cleanly hides map controls behind sheet (fixes 390px target-size overlap)
    if (isMobile) {
      const expandFull = page.getByRole('button', { name: 'Perluas panel ke layar penuh' });
      if (await expandFull.isVisible()) {
        await expandFull.click();
        await expect(page.locator('main#main-content')).toHaveAttribute('data-sheet-state', 'full');
        await expect(page.getByRole('button', { name: 'Cari stasiun atau halte', exact: true })).toBeHidden();
        await page.getByRole('button', { name: 'Perkecil panel ke setengah layar' }).click();
        await expect(page.getByRole('button', { name: 'Cari stasiun atau halte', exact: true })).toBeVisible();
      }
    }
  });

  test('geolocation success nearby discovery with distance vs permission-denied handling, plus route geometry & alternative selection parity', async ({
    page,
    context,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);

    // 1. Geolocation permission granted -> Explore "Terdekat" renders real distance without fabricated data
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -6.2099, longitude: 106.8502 });
    await page.goto('/');
    await page.getByRole('tab', { name: /Halte/i }).click();
    await page.getByRole('button', { name: 'Terdekat', exact: true }).click();
    await expect(page.getByText(/\d+ perhentian dalam radius 3 km/)).toBeVisible({ timeout: 10000 });
    await expect(
      page.locator('main ul[aria-label="Daftar stasiun dan halte"]').getByText(/\d+\s*m|\d+,\d\s*km/).first(),
    ).toBeVisible();

    // 2. Active route geometry & alternative selection triggers 0 extra /api/routes/plan calls
    const planRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) planRequests.push(req.url());
    });
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.locator('.tc-pin-label')).toHaveCount(2);
    expect(planRequests.length).toBe(1);

    const altBtn = page.locator('main button[aria-pressed="false"]').filter({ hasText: /mnt|jam/i }).first();
    if ((await altBtn.count()) > 0) {
      await altBtn.click();
      await expect(page).toHaveURL(/[?&]route=1/);
      expect(planRequests.length).toBe(1);
    }

    // Route-fit control updates label when route is active
    const fitBtn = page.getByRole('button', { name: 'Sesuaikan peta ke rute aktif' });
    if (await fitBtn.isVisible()) {
      await fitBtn.click();
      await expect(page.locator('.leaflet-container')).toHaveCount(1);
    }
  });

  test('geolocation permission denied in Explore Terdekat shows friendly error without calling /api/stops/nearby', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (_ok, err) => err({ code: 1, message: 'User denied Geolocation' }),
        },
      });
    });
    const nearbyCalls = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/stops/nearby')) nearbyCalls.push(req.url());
    });

    await page.goto('/');
    await page.getByRole('tab', { name: /Halte/i }).click();
    await page.getByRole('button', { name: 'Terdekat', exact: true }).click();
    await expect(page.getByText(/Izin lokasi ditolak|tidak dapat dideteksi/i).first()).toBeVisible({
      timeout: 5000,
    });
    expect(nearbyCalls).toHaveLength(0);
  });

  test('dedicated /stops/[id] hierarchy, planner deep-link, 404/error states, live report expiration & offline recovery', async ({
    page,
    context,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);

    // 1. Valid stop detail: zero-report neutral disclosure + metadata + planner link + back link
    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByRole('heading', { level: 1, name: manggarai.name })).toBeVisible();
    await expect(page.getByText('BELUM ADA LAPORAN', { exact: true })).toBeVisible();
    await expect(page.getByText(/bukan jaminan kondisi lengang/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Layanan & Koneksi' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Rencanakan dari sini' })).toHaveAttribute(
      'href',
      `/?from=${manggarai.id}`,
    );
    await expect(page.getByRole('link', { name: 'Rencanakan ke sini' })).toHaveAttribute(
      'href',
      `/?to=${manggarai.id}`,
    );

    // Clicking "Rencanakan dari sini" navigates to home and pre-fills origin
    await page.getByRole('link', { name: 'Rencanakan dari sini' }).click();
    await expect(page).toHaveURL(new RegExp(`\\?from=${manggarai.id}`));
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).toHaveValue(
      new RegExp(manggarai.name),
    );

    // 2. Deterministic report expiration on /stops/[id] removes expired report and returns neutral zero-report copy
    const expIso = new Date(Date.now() + 900).toISOString();
    await page.route(`**/api/stops/${manggarai.id}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          stop: manggarai,
          summary: {
            dominant_severity: 'ramai',
            recent_count: 1,
            total_active_count: 1,
            latest_at: new Date().toISOString(),
            window_minutes: 30,
          },
          reports: [
            {
              id: 987654,
              stop_id: manggarai.id,
              category: 'crowding',
              severity: 'ramai',
              note: 'Laporan uji kedaluwarsa otomatis',
              upvote_count: 0,
              resolve_count: 0,
              created_at: new Date().toISOString(),
              expires_at: expIso,
            },
          ],
          resolve_threshold: 2,
        }),
      });
    }, { times: 1 });

    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByText('Laporan uji kedaluwarsa otomatis')).toBeVisible();
    await expect(page.getByText('Laporan uji kedaluwarsa otomatis')).toBeHidden({ timeout: 4000 });
    await expect(page.getByText('BELUM ADA LAPORAN', { exact: true })).toBeVisible();

    // 3. Offline banner & recovery
    await context.setOffline(true);
    await expect(page.getByText(/Mode offline/i)).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText(/Mode offline/i)).toBeHidden({ timeout: 5000 });

    // 4. Not-found stop shows honest Indonesian unavailable state + back-to-map action
    await page.goto('/stops/99999999');
    await expect(page.getByText('Stasiun atau halte tidak ditemukan')).toBeVisible();
    await expect(page.getByRole('link', { name: /Buka peta/i })).toBeVisible();

    // 5. Server 500 shows error state with retry
    await page.route(`**/api/stops/${manggarai.id}`, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ error: 'Simulasi gangguan server' }),
      });
    }, { times: 1 });
    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByText('Gagal memuat detail stasiun/halte')).toBeVisible();
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(page.getByRole('heading', { level: 1, name: manggarai.name })).toBeVisible();

    // 6. Real active report posted -> visible on /stops/[id]
    const post = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': randomUUID() },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'ramai',
        note: 'Uji laporan aktif UI-V2.6',
      },
    });
    expect(post.status()).toBe(201);
    await page.reload();
    await expect(page.getByText('Uji laporan aktif UI-V2.6')).toBeVisible();
  });
});

test('UNSLOP focus, short sheet transitions and operator display', async ({ page }) => {
  await page.goto('/?from=1&to=2&at=08:00');
  await expect(page.locator('#route-results-heading')).toBeAttached();
  const origin = page.getByLabel('Stasiun atau halte asal', { exact: true });
  const field = origin.locator('..');
  await expect(field).toHaveCSS('border-color', 'rgb(127, 139, 134)');
  await page.keyboard.press('Tab');
  await origin.focus();
  await expect(field).toHaveCSS('outline-color', 'rgb(15, 41, 55)');
  await expect(field).toHaveCSS('outline-width', '2px');
  await expect(field).toHaveCSS('outline-style', 'solid');
  await origin.blur();
  const value = await origin.inputValue();
  const map = page.locator('.leaflet-container');
  await expect(map).toHaveCount(1);
  const controls = page.getByRole('group', { name: 'Kontrol peta' });
  for (const [width, height] of [[640, 400], [720, 450]]) {
    await page.setViewportSize({ width, height });
    await expect(controls).toBeHidden();
    await page.getByLabel('Perluas panel ke layar penuh').click();
    await expect(controls).toBeHidden();
    await page.getByLabel('Perkecil panel ke setengah layar').click();
    await page.getByLabel('Perkecil panel ke tampilan peta').click();
    await expect(controls).toBeVisible();
    await page.getByLabel('Perbesar peta').click({ trial: true });
    await page.getByLabel('Perluas panel perjalanan').click();
    await expect(origin).toHaveValue(value);
    await expect(page.locator('#route-results-heading')).toBeAttached();
    await expect(map).toHaveCount(1);
  }
  await page.goto('/stops/1516');
  await expect(page.getByText('Operator', { exact: true }).locator('..')).toContainText('BisKita Trans Wibawa Mukti');
  await expect(page.getByText('trans_wibawa_mukti')).toHaveCount(0);
});

test('ARCH-201-03 & ARCH-201-05: theme toggle preserves active-route viewport and corridors stay stable across same-mode stop updates', async ({
  page,
  request,
  isMobile,
}) => {
  const { bogor, bundaranHi } = await findStopsByHelper(request);
  expect(bogor && bundaranHi).toBeTruthy();

  await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
  await expect(page.locator('#route-results-heading')).toBeVisible();
  await expect(page.locator('.tc-pin-label')).toHaveCount(2);
  await expect(page.locator('.tc-route-shape-leg').first()).toBeVisible();
  await expect(page.locator('.tc-route-shape-corridor').first()).toBeAttached();

  if (isMobile) {
    const toPeek = page.getByRole('button', { name: 'Perkecil panel ke tampilan peta' });
    if (await toPeek.isVisible()) {
      await toPeek.click();
      await expect(page.locator('main#main-content')).toHaveAttribute('data-sheet-state', 'peek');
    }
  }

  // Wait for any initial fitBounds zoom animation to finish before zooming in (Leaflet ignores zoomIn mid-animation)
  await expect(page.locator('.leaflet-container.leaflet-zoom-anim')).toHaveCount(0);
  await page.waitForTimeout(300);

  // Zoom in once so the viewport deliberately differs from active-route fitBounds,
  // and wait for the resulting debounced bbox /api/stops fetch to complete before measuring theme toggles.
  const initialProxy = await page.evaluate(
    () => document.querySelector('.leaflet-proxy')?.getAttribute('style') ?? '',
  );
  const zoomStopsResponse = page.waitForResponse(
    (res) => {
      try {
        const u = new URL(res.url());
        return u.pathname === '/api/stops' && u.searchParams.has('bbox') && res.ok();
      } catch {
        return false;
      }
    },
    { timeout: 10000 },
  );
  await page.getByRole('button', { name: 'Perbesar peta' }).click();
  await zoomStopsResponse;
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('.leaflet-proxy')?.getAttribute('style') ?? ''),
      { timeout: 5000 },
    )
    .not.toBe(initialProxy);
  await expect(page.locator('.leaflet-container.leaflet-zoom-anim')).toHaveCount(0);
  await page.waitForTimeout(350);

  const beforeTheme = await page.evaluate(() => {
    window.__tcInitialMapEl = document.querySelector('.leaflet-container');
    return {
      pane: document.querySelector('.leaflet-map-pane')?.getAttribute('style') ?? '',
      proxy: document.querySelector('.leaflet-proxy')?.getAttribute('style') ?? '',
    };
  });

  const apiDuringTheme = [];
  const onReq = (req) => {
    try {
      const url = new URL(req.url());
      if (url.pathname === '/api/routes/plan' || url.pathname === '/api/stops' || url.pathname === '/api/routes/shapes') {
        apiDuringTheme.push(url.pathname);
      }
    } catch {
      // ignore
    }
  };
  page.on('request', onReq);

  await page.evaluate(() => document.documentElement.classList.add('dark'));
  await page.waitForTimeout(450);
  const afterDark = await page.evaluate(() => ({
    pane: document.querySelector('.leaflet-map-pane')?.getAttribute('style') ?? '',
    proxy: document.querySelector('.leaflet-proxy')?.getAttribute('style') ?? '',
    sameContainer: document.querySelector('.leaflet-container') === window.__tcInitialMapEl,
    containerCount: document.querySelectorAll('.leaflet-container').length,
  }));

  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await page.waitForTimeout(450);
  const afterLight = await page.evaluate(() => ({
    pane: document.querySelector('.leaflet-map-pane')?.getAttribute('style') ?? '',
    proxy: document.querySelector('.leaflet-proxy')?.getAttribute('style') ?? '',
    sameContainer: document.querySelector('.leaflet-container') === window.__tcInitialMapEl,
    containerCount: document.querySelectorAll('.leaflet-container').length,
  }));
  page.off('request', onReq);

  expect(afterDark.pane).toBe(beforeTheme.pane);
  expect(afterDark.proxy).toBe(beforeTheme.proxy);
  expect(afterLight.pane).toBe(beforeTheme.pane);
  expect(afterLight.proxy).toBe(beforeTheme.proxy);
  expect(afterDark.sameContainer).toBe(true);
  expect(afterLight.sameContainer).toBe(true);
  expect(afterLight.containerCount).toBe(1);
  expect(apiDuringTheme).toEqual([]);
  await expect(page.locator('.tc-pin-label')).toHaveCount(2);
  expect(await page.locator('.tc-route-shape-leg').count()).toBeGreaterThan(0);

  // Verify corridor paths are not torn down when a viewport pan keeps the same mode set
  // by intercepting /api/stops to return reordered stop IDs with identical modes.
  let interceptCount = 0;
  await page.route('**/api/stops?*', async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    if (Array.isArray(json.stops) && json.stops.length > 1) {
      json.stops = [...json.stops].reverse();
      interceptCount += 1;
    }
    await route.fulfill({ response: res, json });
  });

  await page.evaluate(() => {
    window.__tcCorridorMutations = 0;
    const pane = document.querySelector('.leaflet-overlay-pane');
    if (pane) {
      window.__tcCorridorObserver = new MutationObserver((records) => {
        for (const rec of records) {
          for (const n of [...rec.removedNodes, ...rec.addedNodes]) {
            if (n instanceof Element && n.classList.contains('tc-route-shape-corridor')) {
              window.__tcCorridorMutations += 1;
            }
          }
        }
      });
      window.__tcCorridorObserver.observe(pane, { childList: true, subtree: true });
    }
  });

  // Small pan via keyboard arrow on focused map container keeps same mode membership in Jabodetabek
  const panStopsResponse = page.waitForResponse(
    (res) => {
      try {
        const u = new URL(res.url());
        return u.pathname === '/api/stops' && u.searchParams.has('bbox') && res.ok();
      } catch {
        return false;
      }
    },
    { timeout: 10000 },
  );
  const mapEl = page.locator('.leaflet-container');
  await mapEl.focus();
  await page.keyboard.press('ArrowRight');
  await panStopsResponse;
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );

  const corridorMutations = await page.evaluate(() => {
    window.__tcCorridorObserver?.disconnect();
    return window.__tcCorridorMutations ?? 0;
  });
  await page.unroute('**/api/stops?*');
  expect(interceptCount).toBeGreaterThanOrEqual(1);
  expect(corridorMutations).toBe(0);

  // Recenter control fits the active route back into view and keeps route leg visible
  await page.getByRole('button', { name: 'Sesuaikan peta ke rute aktif' }).click();
  await expect(page.locator('.tc-route-shape-leg').first()).toBeVisible();
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
});
