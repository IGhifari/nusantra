import { expect, test } from '@playwright/test';

function installMockWs(page) {
  return page.addInitScript(() => {
    window.__mockWsSockets = [];
    class ReplanMockWebSocket {
      constructor(url) {
        this.url = url;
        this.readyState = 0;
        window.__mockWsSockets.push(this);
        setTimeout(() => {
          if (this.readyState === 0) {
            this.readyState = 1;
            if (this.onopen) this.onopen({});
          }
        }, 15);
      }
      send() {}
      close() {
        this.readyState = 3;
      }
    }
    window.WebSocket = ReplanMockWebSocket;
  });
}

function pushWsDisruption(page, { id, stopId, severity = 'gangguan', category = 'disruption' }) {
  return page.evaluate(
    ({ repId, targetStopId, sev, cat }) => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({
        data: JSON.stringify({
          type: 'new_report',
          stopId: String(targetStopId),
          data: {
            id: repId,
            stop_id: targetStopId,
            category: cat,
            severity: sev,
            note: 'Gangguan sinyal uji RT-05',
            upvote_count: 0,
            resolve_count: 0,
            created_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          },
        }),
      });
    },
    { repId: id, targetStopId: stopId, sev: severity, cat: category }
  );
}

test.describe('Phase 19.3: Active-Journey Disruption Replanning (RT-05)', () => {
  test.skip(({ isMobile }) => isMobile, 'Desktop-focused deterministic WS disruption suite');

  test('A/B/C/D/J: relevant disruption replans from completed snapshot, isolates defaults, ignores unrelated, and syncs URL', async ({ page }) => {
    await installMockWs(page);

    const planRequests = [];
    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      const req = route.request();
      const parsed = new URL(req.url());
      planRequests.push({
        from: parsed.searchParams.get('from'),
        to: parsed.searchParams.get('to'),
        sort: parsed.searchParams.get('sort'),
        depart_at: parsed.searchParams.get('depart_at'),
        avoid_disruptions: parsed.searchParams.get('avoid_disruptions'),
        hasDeviceId: 'x-device-id' in req.headers(),
      });
      await route.continue();
    });

    await page.goto('/?from=1&to=2&sort=cheapest&at=08:00');
    await expect(page.getByRole('button', { name: 'Cari Rute' })).toBeVisible({ timeout: 10000 });
    // Wait for initial deep-linked plan to complete
    await expect.poll(() => planRequests.length, { timeout: 15000 }).toBeGreaterThanOrEqual(1);
    await expect(
      page.locator('section[aria-label="Ringkasan rute aktif"]').getByRole('button', { name: /Favorit|Tersimpan/ })
    ).toBeVisible({ timeout: 10000 });

    const initialReq = planRequests[planRequests.length - 1];
    expect(initialReq.sort).toBe('cheapest');
    expect(initialReq.depart_at).toBe('08:00');
    expect(initialReq.hasDeviceId).toBe(false);

    // B: Unrelated disruption (stop 999999) must NOT trigger alert or Cari alternatif
    await pushWsDisruption(page, { id: 9701, stopId: 999999 });
    await expect(page.getByRole('button', { name: 'Cari alternatif' })).toHaveCount(0);

    // C: Edit mutable planner draft without submitting (type unsubmitted text in destination combobox)
    const destCombo = page.getByRole('combobox').nth(1);
    await destCombo.click();
    await destCombo.fill('Manggarai');

    // A: Deliver relevant disruption on origin stop (id=1, on displayed itinerary)
    const countBeforeReplan = planRequests.length;
    await pushWsDisruption(page, { id: 9702, stopId: Number(initialReq.from) });
    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole('link', { name: 'Lihat halte' })).toBeVisible();

    await replanBtn.click();
    await expect.poll(() => planRequests.length, { timeout: 10000 }).toBe(countBeforeReplan + 1);

    const replanReq = planRequests[planRequests.length - 1];
    expect(replanReq.from).toBe(initialReq.from);
    expect(replanReq.to).toBe(initialReq.to);
    expect(replanReq.sort).toBe('cheapest');
    expect(replanReq.depart_at).toBe('08:00'); // Completed snapshot, NOT mutable draft 19:45
    expect(replanReq.avoid_disruptions).toBe('true');
    expect(replanReq.hasDeviceId).toBe(false);

    // D: Global passenger defaults (tc_planner_prefs_v1) must NOT be mutated to avoidDisruptions=true
    const storedPrefs = await page.evaluate(() => localStorage.getItem('tc_planner_prefs_v1'));
    if (storedPrefs) {
      expect(JSON.parse(storedPrefs).avoidDisruptions).not.toBe(true);
    }

    // J: Browser URL synced with avoid_disruptions=1
    await expect.poll(() => new URL(page.url()).searchParams.get('avoid_disruptions'), { timeout: 5000 }).toBe('1');
  });

  test('E/F/G/H/I: handles HTTP failure, empty routes, rapid clicks, still-affected disclosure, offline, and report removal', async ({ page }) => {
    await installMockWs(page);

    let mode = 'normal';
    let replanCalls = 0;
    const initialPlanDepartAts = [];

    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      const parsed = new URL(route.request().url());
      if (parsed.searchParams.get('avoid_disruptions') !== 'true') {
        initialPlanDepartAts.push(parsed.searchParams.get('depart_at'));
        await route.continue();
        return;
      }
      replanCalls += 1;
      if (mode === 'fail500') {
        await new Promise((r) => setTimeout(r, 250));
        await route.fulfill({
          status: 500,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Simulated server failure' }),
        });
        return;
      }
      if (mode === 'empty') {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({
            origin: { id: 1, code: 'B26', name: 'Bogor', mode: 'krl', region_code: 'jabodetabek', latitude: -6.59, longitude: 106.79 },
            destination: { id: 2, code: 'B25', name: 'Cilebut', mode: 'krl', region_code: 'jabodetabek', latitude: -6.53, longitude: 106.8 },
            routes: [],
          }),
        });
        return;
      }
      // G: Pass through to real backend (origin stop 1 is still on route -> still_affected)
      await route.continue();
    });

    const initialPlanResPromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname === '/api/routes/plan' && res.status() === 200,
    );
    await page.goto('/?from=1&to=2&at=08:00');
    const initialPlanRes = await initialPlanResPromise;
    const initialPlanBody = await initialPlanRes.json();
    expect(Array.isArray(initialPlanBody.routes) && initialPlanBody.routes.length > 0).toBe(true);
    expect(initialPlanDepartAts[initialPlanDepartAts.length - 1]).toBe('08:00');
    await expect(
      page.locator('section[aria-label="Ringkasan rute aktif"]').getByRole('button', { name: /Favorit|Tersimpan/ })
    ).toBeVisible({ timeout: 15000 });

    const historyBefore = await page.evaluate(() => localStorage.getItem('tc_route_history_v1'));

    // Trigger disruption on stop 1
    await pushWsDisruption(page, { id: 9801, stopId: 1 });
    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 5000 });

    // E + F: HTTP 500 + rapid double-click -> only 1 request, previous route preserved, error toast shown
    mode = 'fail500';
    await page.clock.install();
    await replanBtn.click();
    await replanBtn.click({ force: true }).catch(() => {});
    await expect(page.getByText('Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.')).toBeVisible({ timeout: 5000 });
    expect(replanCalls).toBe(1);
    await page.clock.fastForward(6000);
    const errorToast = page.getByRole('alert').filter({ hasText: 'Alternatif perjalanan belum tersedia' });
    await expect(errorToast).toBeVisible();
    await errorToast.getByRole('button', { name: 'Tutup notifikasi' }).click();
    await expect(errorToast).toHaveCount(0);
    await expect(
      page.locator('section[aria-label="Ringkasan rute aktif"]').getByRole('button', { name: /Favorit|Tersimpan/ })
    ).toBeVisible();

    // E: Zero routes -> previous route preserved, history unchanged
    mode = 'empty';
    await replanBtn.click();
    await expect(page.getByText('Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.')).toBeVisible({ timeout: 5000 });
    const historyAfterFailures = await page.evaluate(() => localStorage.getItem('tc_route_history_v1'));
    expect(historyAfterFailures).toBe(historyBefore);

    // H: Offline -> no misleading success, 0 network calls, previous route preserved
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    });
    const callsBeforeOffline = replanCalls;
    await replanBtn.click();
    await expect(page.getByText('Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.')).toBeVisible({ timeout: 5000 });
    expect(replanCalls).toBe(callsBeforeOffline);

    // Recover online -> G: still affected disclosure (origin stop 1 remains on route)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    });
    mode = 'normal';
    await replanBtn.click();
    await expect(page.getByText('Rute ini masih dapat terdampak laporan gangguan.')).toBeVisible({ timeout: 10000 });

    // I: Report removal clears alert cleanly
    await pushWsDisruption(page, { id: 9802, stopId: 1 });
    await expect(page.getByRole('button', { name: 'Cari alternatif' })).toBeVisible({ timeout: 5000 });
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({ data: JSON.stringify({ type: 'report_removed', stop_id: 1, report_id: 9802 }) });
    });
    await expect(page.getByRole('button', { name: 'Cari alternatif' })).toHaveCount(0, { timeout: 5000 });
  });

  test('AUD-194-01: clears expired disruption while lengang/ramai remains, retains valid second urgent report, and ignores unrelated removal without auto-replan', async ({ page }) => {
    await installMockWs(page);

    let planRequests = 0;
    const planDepartAts = [];
    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      planRequests += 1;
      planDepartAts.push(new URL(route.request().url()).searchParams.get('depart_at'));
      await route.continue();
    });

    await page.route((url) => url.pathname === '/api/stops', async (route) => {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.searchParams.get('has_reports') === 'true') {
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({
            count: 1,
            total_count: 1,
            truncated: false,
            stops: [
              {
                id: 1,
                code: 'B26',
                name: 'Bogor',
                mode: 'krl',
                region_code: 'jabodetabek',
                latitude: -6.5956,
                longitude: 106.7905,
                live_status: {
                  category: 'crowding',
                  severity: 'lengang',
                  report_count: 1,
                  latest_at: new Date().toISOString(),
                },
              },
            ],
          }),
        });
        return;
      }
      await route.continue();
    });

    const initialPlanResPromise = page.waitForResponse(
      (res) => new URL(res.url()).pathname === '/api/routes/plan' && res.status() === 200,
    );
    await page.goto('/?from=1&to=2&at=08:00');
    const initialPlanRes = await initialPlanResPromise;
    const initialPlanBody = await initialPlanRes.json();
    expect(Array.isArray(initialPlanBody.routes) && initialPlanBody.routes.length > 0).toBe(true);
    expect(planDepartAts[planDepartAts.length - 1]).toBe('08:00');
    await expect(page.locator('#route-results-heading')).toBeVisible({ timeout: 15000 });
    const planCountAfterInitial = planRequests;

    // 1. Short-lived disruption (expires in 700ms) while lengang remains active -> alert & Cari alternatif must clear
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({
        data: JSON.stringify({
          type: 'new_report',
          stopId: '1',
          data: {
            id: 9921,
            stop_id: 1,
            category: 'disruption',
            severity: 'gangguan',
            note: 'Gangguan singkat',
            upvote_count: 0,
            resolve_count: 0,
            created_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 700).toISOString(),
          },
        }),
      });
    });

    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 5000 });
    await expect(replanBtn).toHaveCount(0, { timeout: 5000 });

    // 2. Two urgent reports (disruption 9923 + penuh_sesak 9924); unrelated removal 9999 must NOT clear alert
    await pushWsDisruption(page, { id: 9923, stopId: 1, category: 'disruption', severity: 'gangguan' });
    await pushWsDisruption(page, { id: 9924, stopId: 1, category: 'crowding', severity: 'penuh_sesak' });
    await expect(replanBtn).toBeVisible({ timeout: 5000 });

    // Unrelated report removal at same stop must preserve valid disruption alert
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({ data: JSON.stringify({ type: 'report_removed', stop_id: 1, report_id: 9999 }) });
    });
    await expect(replanBtn).toBeVisible();

    // Removing 9923 retains alert because penuh_sesak 9924 is still active
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({ data: JSON.stringify({ type: 'report_removed', stop_id: 1, report_id: 9923 }) });
    });
    await expect(replanBtn).toBeVisible();

    // Removing final urgent report 9924 clears alert & Cari alternatif
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({ data: JSON.stringify({ type: 'report_removed', stop_id: 1, report_id: 9924 }) });
    });
    await expect(replanBtn).toHaveCount(0, { timeout: 5000 });

    // Zero automatic route requests from expiration or removal
    expect(planRequests).toBe(planCountAfterInitial);
  });
});
