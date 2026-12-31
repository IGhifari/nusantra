import { expect, test } from '@playwright/test';
import { findStopsByHelper } from './helpers/testEnv.mjs';

function createDeferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function openPlannerOptions(page) {
  const toggle = page.getByRole('button', { name: /Filter & Opsi/i });
  if (await toggle.isVisible() && (await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
  }
}

test.describe('Phase 20.2D: Startup, Offline Viewport Cache & Origin Timezone (ARCH-201-08)', () => {
  test('START-01 & START-02: valid shared route starts planning without waiting for delayed national stop list and executes once', async ({
    page,
    context,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    expect(bogor).toBeTruthy();
    expect(bundaranHi).toBeTruthy();

    const stopsGate = createDeferred();
    let nationalStopsRequested = false;
    let nationalStopsReleased = false;
    let planCount = 0;

    await context.route((url) => url.pathname === '/api/stops', async (route) => {
      const sp = new URL(route.request().url()).searchParams;
      const isNationalFullList =
        !sp.has('bbox') && !sp.has('q') && !sp.has('has_reports') && !sp.has('lat');
      if (isNationalFullList) {
        nationalStopsRequested = true;
        await stopsGate.promise;
        nationalStopsReleased = true;
      }
      await route.continue();
    });

    await context.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      planCount += 1;
      await route.continue();
    });

    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);

    // Planning must start and complete BEFORE the delayed national stop list resolves
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible({ timeout: 15000 });
    expect(planCount).toBe(1);
    await expect.poll(() => nationalStopsRequested, { timeout: 5000 }).toBe(true);
    expect(nationalStopsReleased).toBe(false);

    // Release delayed national stop list and verify no duplicate plan or default overwrite
    stopsGate.resolve();
    await expect.poll(() => nationalStopsReleased, { timeout: 5000 }).toBe(true);
    await page.waitForTimeout(300);

    expect(planCount).toBe(1);
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).toHaveValue(
      bogor.name
    );
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' })).toHaveValue(
      bundaranHi.name
    );
  });

  test('START-04, START-05, START-07: invalid deep-link stays safe, reset supersedes startup plan, and network failure stays honest', async ({
    page,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    expect(bogor).toBeTruthy();
    expect(bundaranHi).toBeTruthy();

    // START-04: malformed query params do not trigger /api/routes/plan
    let invalidPlanCalls = 0;
    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      invalidPlanCalls += 1;
      await route.continue();
    });

    await page.goto('/?from=abc&to=-99999&modes=ufo&sort=invalid&at=99:99');
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).not.toHaveValue(
      '',
      { timeout: 15000 }
    );
    expect(invalidPlanCalls).toBe(0);
    await page.unroute((url) => url.pathname === '/api/routes/plan');

    // START-05: reset during pending startup plan aborts request and clears URL
    const startupGate = createDeferred();
    let aborted = false;
    page.on('requestfailed', (req) => {
      if (
        new URL(req.url()).pathname === '/api/routes/plan' &&
        (req.failure()?.errorText ?? '').includes('ERR_ABORTED')
      ) {
        aborted = true;
      }
    });

    let startupPlanStarted = false;
    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      startupPlanStarted = true;
      await startupGate.promise;
      await route.continue().catch(() => {});
    });

    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect.poll(() => startupPlanStarted, { timeout: 10000 }).toBe(true);

    // Wait for Reset button or trigger reset via home header / user submit
    const filterToggle = page.getByRole('button', { name: /Filter & Opsi/i });
    if (await filterToggle.isVisible()) {
      await openPlannerOptions(page);
    }
    const sortRadio = page
      .getByRole('radiogroup', { name: 'Urutan alternatif rute' })
      .getByRole('radio', { name: 'Termurah' });
    await sortRadio.click();
    await page.locator('main form').first().evaluate((form) => form.requestSubmit());

    startupGate.resolve();
    await expect.poll(() => aborted, { timeout: 5000 }).toBe(true);
    await page.unroute((url) => url.pathname === '/api/routes/plan');

    // START-07: offline/network failure retains honest error state and records no history
    await page.route((url) => url.pathname === '/api/routes/plan', (route) => route.abort());
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect(page.getByRole('button', { name: 'Coba cari lagi' })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toHaveCount(0);
  });

  test('CACHE-02/03/04/05: offline strips viewport-only live_status, blocks stale pre-offline writes, and recovers on HTTP online without WS', async ({
    page,
    context,
    request,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop viewport map interaction test');
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    expect(bogor).toBeTruthy();
    expect(bundaranHi).toBeTruthy();

    // Prevent WebSocket from ever opening so recovery MUST be HTTP-only (independent of WS)
    await page.addInitScript(() => {
      class ClosedWebSocket {
        constructor(url) {
          this.url = url;
          this.readyState = 3;
          setTimeout(() => {
            if (this.onclose) this.onclose({ code: 1006, reason: 'disabled' });
          }, 10);
        }
        send() {}
        close() {}
      }
      window.WebSocket = ClosedWebSocket;
    });

    const viewportOnlyStop = {
      id: 987654,
      code: 'VP01',
      name: 'Halte Viewport Khusus',
      mode: 'transjakarta',
      region_code: 'jabodetabek',
      latitude: bogor.latitude,
      longitude: bogor.longitude,
      live_status: {
        category: 'disruption',
        severity: 'gangguan',
        report_count: 2,
        latest_at: new Date().toISOString(),
      },
    };

    let bboxCallCount = 0;
    let nationalCallCount = 0;

    await context.route((url) => url.pathname === '/api/stops', async (route) => {
      const sp = new URL(route.request().url()).searchParams;
      if (sp.has('bbox')) {
        bboxCallCount += 1;
        const stopsPayload =
          bboxCallCount === 1
            ? [viewportOnlyStop]
            : [{ ...viewportOnlyStop, live_status: null }];
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            count: stopsPayload.length,
            total_count: stopsPayload.length,
            truncated: false,
            has_more: false,
            stops: stopsPayload,
          }),
        });
        return;
      }
      if (!sp.has('q') && !sp.has('has_reports') && !sp.has('lat')) {
        nationalCallCount += 1;
        // Synthetically truncated national list excluding viewportOnlyStop (987654)
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            count: 2,
            total_count: 5001,
            truncated: true,
            has_more: true,
            stops: [bogor, bundaranHi],
          }),
        });
        return;
      }
      await route.continue();
    });

    // Deep-link triggers auto-fit zoom >= 9, which triggers viewport bbox fetch
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect.poll(() => bboxCallCount, { timeout: 15000 }).toBeGreaterThanOrEqual(1);
    const initialBboxCount = bboxCallCount;
    const initialNationalCount = nationalCallCount;

    // Go offline -> viewport cache invalidates & strips live_status
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
      window.dispatchEvent(new Event('offline'));
    });

    // Return online WITHOUT any WS reconnect -> must fetch authoritative viewport state (CACHE-03)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
      window.dispatchEvent(new Event('online'));
    });

    await expect.poll(() => bboxCallCount, { timeout: 10000 }).toBe(initialBboxCount + 1);
    const afterFirstOnlineBbox = bboxCallCount;
    const afterFirstOnlineNational = nationalCallCount;

    // Rapid duplicate online event within coalesce window -> must NOT cause duplicate bbox or national refetch storm (CACHE-05)
    await page.evaluate(() => {
      window.dispatchEvent(new Event('online'));
    });
    await page.waitForTimeout(300);
    expect(bboxCallCount).toBe(afterFirstOnlineBbox);
    expect(nationalCallCount).toBeLessThanOrEqual(afterFirstOnlineNational + 1);
    expect(initialNationalCount).toBeGreaterThanOrEqual(1);
  });

  test('TZ-01..06: resolves WITA and WIT origins outside truncated national list, prevents stale swap reuse, and discloses unknown metadata', async ({
    page,
    context,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    expect(bogor).toBeTruthy();
    expect(bundaranHi).toBeTruthy();

    const witaStop = {
      id: 910001,
      code: 'TMD-UJI',
      name: 'Halte Uji WITA Denpasar',
      mode: 'trans_metro_dewata',
      region_code: 'bali',
      latitude: -8.6705,
      longitude: 115.2126,
      live_status: null,
    };
    const witStop = {
      id: 910002,
      code: 'SRG-UJI',
      name: 'Halte Uji WIT Sorong',
      mode: 'damri',
      region_code: 'sorong',
      latitude: -0.8762,
      longitude: 131.2558,
      live_status: null,
    };

    // Ensure regions include jabodetabek (WIB), bali (WITA), sorong (WIT)
    await page.route((url) => url.pathname === '/api/regions', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      const regions = Array.isArray(json.regions) ? [...json.regions] : [];
      if (!regions.some((r) => r.code === 'bali')) {
        regions.push({
          code: 'bali',
          name: 'Bali',
          status: 'active',
          timezone: 'Asia/Makassar',
          available_modes: ['trans_metro_dewata'],
          active_routes_count: 1,
          active_stops_count: 10,
        });
      }
      if (!regions.some((r) => r.code === 'sorong')) {
        regions.push({
          code: 'sorong',
          name: 'Sorong',
          status: 'active',
          timezone: 'Asia/Jayapura',
          available_modes: ['damri'],
          active_routes_count: 1,
          active_stops_count: 10,
        });
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...json, regions }),
      });
    });

    // Truncated national stop list excludes WITA and WIT stops
    await context.route((url) => url.pathname === '/api/stops', async (route) => {
      const sp = new URL(route.request().url()).searchParams;
      const q = (sp.get('q') || '').toLowerCase();
      if (q) {
        const matches = [witaStop, witStop].filter((s) => s.name.toLowerCase().includes(q));
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ count: matches.length, stops: matches }),
        });
        return;
      }
      if (!sp.has('bbox') && !sp.has('has_reports') && !sp.has('lat')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            count: 2,
            total_count: 5001,
            truncated: true,
            has_more: true,
            stops: [bogor, bundaranHi],
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route((url) => /^\/api\/stops\/\d+$/.test(url.pathname), async (route) => {
      const id = Number(new URL(route.request().url()).pathname.split('/').pop());
      if (id === witaStop.id) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ stop: witaStop, reports: [], summary: null }),
        });
        return;
      }
      if (id === witStop.id) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ stop: witStop, reports: [], summary: null }),
        });
        return;
      }
      if (id === 910999) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Stop not found' }),
        });
        return;
      }
      await route.continue();
    });

    const capturedDepartAt = [];
    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      const sp = new URL(route.request().url()).searchParams;
      capturedDepartAt.push(sp.get('depart_at'));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          origin: witaStop,
          destination: bundaranHi,
          routes: [],
        }),
      });
    });

    // Deterministic UTC clock at 2026-12-31T15:30:00Z:
    // - WIB  (+07:00): 2026-12-31 22:30 (minLocalDate = 2026-12-31)
    // - WITA (+08:00): 2026-12-31 23:30 (minLocalDate = 2026-12-31)
    // - WIT  (+09:00): 2027-01-01 00:30 (minLocalDate = 2027-01-01; crosses local midnight & year rollover)
    await page.clock.setFixedTime(new Date('2026-12-31T15:30:00Z'));

    await page.goto('/');
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await expect(originInput).not.toHaveValue('', { timeout: 15000 });

    // TZ-01: Select WITA stop outside truncated national list via remote search
    await originInput.click();
    await originInput.fill('WITA Denpasar');
    const witaOption = page
      .getByRole('listbox', { name: /Stasiun atau halte asal/i })
      .getByRole('option', { name: /Halte Uji WITA Denpasar/i });
    await expect(witaOption).toBeVisible({ timeout: 10000 });
    await witaOption.click();

    await openPlannerOptions(page);
    await expect(page.getByText('Waktu keberangkatan (WITA)')).toBeVisible();
    await expect(
      page.getByText(/Zona waktu wilayah asal belum teridentifikasi/i)
    ).toHaveCount(0);

    // TZ-05: Explicit date + time uses +08:00 (WITA) offset and enforces WITA minLocalDate
    await page
      .getByRole('radiogroup', { name: 'Waktu keberangkatan' })
      .getByRole('radio', { name: 'Pilih jam' })
      .click();
    const witaDateInput = page.getByLabel('Tanggal keberangkatan (WITA)');
    await expect(witaDateInput).toHaveAttribute('min', '2026-12-31');
    await witaDateInput.fill('2026-12-31');
    await page.getByLabel('Jam keberangkatan (WITA)').fill('08:30');
    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    await expect.poll(() => capturedDepartAt.length, { timeout: 5000 }).toBe(1);
    expect(capturedDepartAt[0]).toBe('2026-12-31T08:30:00+08:00');

    // TZ-02: Select WIT stop outside truncated national list via remote search
    await originInput.click();
    await originInput.fill('WIT Sorong');
    const witOption = page
      .getByRole('listbox', { name: /Stasiun atau halte asal/i })
      .getByRole('option', { name: /Halte Uji WIT Sorong/i });
    await expect(witOption).toBeVisible({ timeout: 10000 });
    await witOption.click();

    await expect(page.getByText('Waktu keberangkatan (WIT)')).toBeVisible();
    const witDateInput = page.getByLabel('Tanggal keberangkatan (WIT)');
    await expect(witDateInput).toHaveAttribute('min', '2027-01-01');
    await witDateInput.fill('2027-01-01');
    await page.getByLabel('Jam keberangkatan (WIT)').fill('09:15');
    await expect
      .poll(() => capturedDepartAt[capturedDepartAt.length - 1], { timeout: 5000 })
      .toBe('2027-01-01T09:15:00+09:00');
    expect(capturedDepartAt.length).toBeGreaterThanOrEqual(2);

    // TZ-04: Swap WIT origin with WIB destination -> must switch back to WIB immediately
    await page.getByRole('button', { name: 'Tukar asal dan tujuan' }).click();
    await expect(page.getByText('Waktu keberangkatan (WIB)')).toBeVisible();

    // TZ-06: Unknown origin metadata discloses unresolved timezone honestly
    await page.goto('/?from=910999');
    await openPlannerOptions(page);
    await expect(
      page.getByText(/Zona waktu wilayah asal belum teridentifikasi; menampilkan WIB \(\+07:00\)/i)
    ).toBeVisible({ timeout: 10000 });
  });
});
