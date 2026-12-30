import { expect, test } from '@playwright/test';

function createDeferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function installMockWs(page) {
  return page.addInitScript(() => {
    window.__mockWsSockets = [];
    class LifecycleMockWebSocket {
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
    window.WebSocket = LifecycleMockWebSocket;
  });
}

function pushWsDisruption(page, { id, stopId }) {
  return page.evaluate(
    ({ repId, targetStopId }) => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({
        data: JSON.stringify({
          type: 'new_report',
          stopId: String(targetStopId),
          data: {
            id: repId,
            stop_id: targetStopId,
            category: 'disruption',
            severity: 'gangguan',
            note: 'Gangguan sinyal uji ARCH-201-04',
            upvote_count: 0,
            resolve_count: 0,
            created_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          },
        }),
      });
    },
    { repId: id, targetStopId: stopId }
  );
}

test.describe('Phase 20.2C: Planner Request Lifecycle & Cancellation (ARCH-201-04)', () => {
  test('PLAN-02/03/04/05/13: superseding normal plan aborts older request, avoids false errors, and keeps winning URL/history', async ({
    page,
  }) => {
    const failedUrls = [];
    page.on('requestfailed', (req) => {
      if (new URL(req.url()).pathname === '/api/routes/plan') {
        failedUrls.push({
          url: req.url(),
          errorText: req.failure()?.errorText ?? '',
        });
      }
    });

    const firstGate = createDeferred();
    let planCallCount = 0;
    let firstSort = null;
    let secondSort = null;

    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      planCallCount += 1;
      const parsed = new URL(route.request().url());
      if (planCallCount === 1) {
        firstSort = parsed.searchParams.get('sort') || 'fastest';
        await firstGate.promise;
        await route.continue().catch(() => {});
        return;
      }
      secondSort = parsed.searchParams.get('sort') || 'fastest';
      await route.continue();
    });

    await page.goto('/?from=1&to=2&at=08:00');
    await expect.poll(() => planCallCount, { timeout: 15000 }).toBe(1);
    expect(firstSort).toBe('fastest');

    // Open filters on mobile if needed, switch sort to Termurah, and submit request B while request A is pending
    const filterToggle = page.getByRole('button', { name: /Filter & Opsi/i });
    if (await filterToggle.isVisible() && (await filterToggle.getAttribute('aria-expanded')) === 'false') {
      await filterToggle.click();
    }

    await page.getByRole('radiogroup', { name: 'Urutan alternatif rute' }).getByRole('radio', { name: 'Termurah' }).click();
    await page.locator('main form').first().evaluate((form) => form.requestSubmit());

    await expect.poll(() => planCallCount, { timeout: 10000 }).toBe(2);
    expect(secondSort).toBe('cheapest');

    // Release gate for request A after B has started (A was aborted by browser)
    firstGate.resolve();

    // Wait for winning result B to render
    await expect(
      page.locator('section[aria-label="Ringkasan rute aktif"]').getByRole('button', { name: /Favorit|Tersimpan/ })
    ).toBeVisible({ timeout: 15000 });

    // Request A was aborted and no false network/abort error is displayed
    await expect
      .poll(() => failedUrls.some((f) => f.errorText.includes('ERR_ABORTED')), { timeout: 5000 })
      .toBe(true);
    await expect(page.getByText(/Tidak dapat terhubung ke layanan rute/i)).toHaveCount(0);

    // URL reflects winning request B (sort=cheapest)
    await expect.poll(() => new URL(page.url()).searchParams.get('sort'), { timeout: 5000 }).toBe('cheapest');

    // History records winning request B with sort=cheapest
    const historyRaw = await page.evaluate(() => localStorage.getItem('tc_route_history_v1'));
    expect(historyRaw).toBeTruthy();
    const history = JSON.parse(historyRaw);
    expect(history[0]?.sort).toBe('cheapest');
  });

  test('PLAN-06: reset during active disruption replan aborts in-flight request and clears URL without stale results', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop-focused WS disruption reset check');
    await installMockWs(page);

    const failedUrls = [];
    page.on('requestfailed', (req) => {
      if (new URL(req.url()).pathname === '/api/routes/plan') {
        failedUrls.push({
          avoid: new URL(req.url()).searchParams.get('avoid_disruptions'),
          errorText: req.failure()?.errorText ?? '',
        });
      }
    });

    const replanGate = createDeferred();
    let replanStarted = false;

    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      const parsed = new URL(route.request().url());
      if (parsed.searchParams.get('avoid_disruptions') === 'true') {
        replanStarted = true;
        await replanGate.promise;
        await route.continue().catch(() => {});
        return;
      }
      await route.continue();
    });

    await page.goto('/?from=1&to=2&at=08:00');
    await expect(
      page.locator('section[aria-label="Ringkasan rute aktif"]').getByRole('button', { name: /Favorit|Tersimpan/ })
    ).toBeVisible({ timeout: 15000 });

    await pushWsDisruption(page, { id: 9900, stopId: 1 });
    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 5000 });
    await replanBtn.click();
    await expect.poll(() => replanStarted, { timeout: 5000 }).toBe(true);

    const resetBtn = page.getByRole('button', { name: 'Reset', exact: true });
    await expect(resetBtn).toBeVisible({ timeout: 5000 });
    await resetBtn.click();

    replanGate.resolve();

    await expect
      .poll(() => failedUrls.some((f) => f.avoid === 'true' && f.errorText.includes('ERR_ABORTED')), { timeout: 5000 })
      .toBe(true);
    await expect.poll(() => new URL(page.url()).searchParams.get('from'), { timeout: 5000 }).toBeNull();
    await expect(page.locator('section[aria-label="Ringkasan rute aktif"]')).toHaveCount(0);
    await expect(page.getByText(/Tidak dapat terhubung ke layanan rute/i)).toHaveCount(0);
  });

  test('PLAN-07: navigating away during active plan aborts the in-flight request on unmount', async ({
    page,
  }) => {
    const failedUrls = [];
    page.on('requestfailed', (req) => {
      if (new URL(req.url()).pathname === '/api/routes/plan') {
        failedUrls.push(req.failure()?.errorText ?? '');
      }
    });

    const gate = createDeferred();
    let planCalls = 0;

    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      planCalls += 1;
      await gate.promise;
      await route.continue().catch(() => {});
    });

    await page.goto('/?from=1&to=2&at=08:00');
    await expect.poll(() => planCalls, { timeout: 15000 }).toBe(1);

    await page.goto('/tentang');
    gate.resolve();

    await expect.poll(() => failedUrls.some((e) => e.includes('ERR_ABORTED')), { timeout: 5000 }).toBe(true);
  });

  test('PLAN-09: normal plan supersedes in-flight disruption replan without stale overwrite', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Desktop-focused WS disruption supersession check');
    await installMockWs(page);

    const failedUrls = [];
    page.on('requestfailed', (req) => {
      if (new URL(req.url()).pathname === '/api/routes/plan') {
        failedUrls.push({
          avoid: new URL(req.url()).searchParams.get('avoid_disruptions'),
          errorText: req.failure()?.errorText ?? '',
        });
      }
    });

    const replanGate = createDeferred();
    let replanStarted = false;
    let normalSupersedeSeen = false;

    await page.route((url) => url.pathname === '/api/routes/plan', async (route) => {
      const parsed = new URL(route.request().url());
      if (parsed.searchParams.get('avoid_disruptions') === 'true') {
        replanStarted = true;
        await replanGate.promise;
        await route.continue().catch(() => {});
        return;
      }
      if (replanStarted && parsed.searchParams.get('sort') === 'cheapest') {
        normalSupersedeSeen = true;
      }
      await route.continue();
    });

    await page.goto('/?from=1&to=2&at=08:00');
    await expect(
      page.locator('section[aria-label="Ringkasan rute aktif"]').getByRole('button', { name: /Favorit|Tersimpan/ })
    ).toBeVisible({ timeout: 15000 });

    await pushWsDisruption(page, { id: 9901, stopId: 1 });
    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 5000 });
    await replanBtn.click();
    await expect.poll(() => replanStarted, { timeout: 5000 }).toBe(true);

    // User chooses a different sort (normal executePlan) while disruption replan is pending
    await page.getByRole('radiogroup', { name: 'Urutan alternatif rute' }).getByRole('radio', { name: 'Termurah' }).click();
    await expect.poll(() => normalSupersedeSeen, { timeout: 10000 }).toBe(true);

    replanGate.resolve();

    await expect
      .poll(
        () => failedUrls.some((f) => f.avoid === 'true' && f.errorText.includes('ERR_ABORTED')),
        { timeout: 5000 }
      )
      .toBe(true);
    await expect.poll(() => new URL(page.url()).searchParams.get('sort'), { timeout: 5000 }).toBe('cheapest');
    await expect.poll(() => new URL(page.url()).searchParams.get('avoid_disruptions'), { timeout: 5000 }).toBe('0');
  });
});
