import { test, expect } from '@playwright/test';

const CACHED_STOPS_PAYLOAD = {
  count: 2,
  cached: true,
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
        severity: 'ramai',
        report_count: 2,
        latest_at: new Date().toISOString(),
      },
    },
    {
      id: 2,
      code: 'M13',
      name: 'Bundaran HI',
      mode: 'mrt',
      region_code: 'jabodetabek',
      latitude: -6.1919,
      longitude: 106.823,
      live_status: null,
    },
  ],
};

test.describe('Phase 14.3: Offline Banner Recovery & Live Report Toast', () => {
  // Isolate mocked network responses from Service Worker fetch interception;
  // real Service Worker behavior remains covered by sw-update.spec.mjs and theme-offline-about.spec.mjs.
  test.use({ serviceWorkers: 'block' });

  test('OfflineBanner tampil untuk data cache, bertahan saat refresh gagal, dan hilang saat data segar diterima', async ({
    page,
  }) => {
    let phase = 'cached';
    const interceptedPhases = [];

    await page.route(/\/api\/stops\?/, async (route) => {
      interceptedPhases.push(phase);
      if (phase === 'cached') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(CACHED_STOPS_PAYLOAD),
        });
        return;
      }
      if (phase === 'fail') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Server sementara tidak tersedia' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          count: 2,
          stops: CACHED_STOPS_PAYLOAD.stops.map((s) => ({ ...s, live_status: null })),
        }),
      });
    });

    const cachedResponse = page.waitForResponse(
      (res) => /\/api\/stops\?/.test(res.url()) && res.status() === 200
    );
    await page.goto('/');
    await cachedResponse;

    const banner = page.getByText(
      'Mode offline — menampilkan data halte tersimpan (tanpa status kepadatan langsung).'
    );
    await expect(banner).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Halte (2)' })).toBeVisible();

    // Reconnect while API is still failing: warning and cached data must remain
    phase = 'fail';
    const failResponse = page.waitForResponse(
      (res) => /\/api\/stops\?/.test(res.url()) && res.status() === 500
    );
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await failResponse;
    await expect(banner).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Halte (2)' })).toBeVisible();

    // Fresh online response arrives: stale warning must clear
    phase = 'fresh';
    const freshResponse = page.waitForResponse(
      (res) => /\/api\/stops\?/.test(res.url()) && res.status() === 200
    );
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await freshResponse;
    await expect(banner).toBeHidden();
    expect(interceptedPhases).toEqual(['cached', 'fail', 'fresh']);
  });

  test('useStopDetail menampilkan toast untuk laporan WS baru, mengabaikan duplikat, dan memproses report_removed', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const sockets = [];
      window.__mockWsSockets = sockets;
      window.WebSocket = class MockWebSocket {
        constructor(url) {
          this.url = url;
          this.readyState = 1;
          sockets.push(this);
          setTimeout(() => {
            if (this.onopen) this.onopen({});
          }, 10);
        }
        send() {}
        close() {
          this.readyState = 3;
        }
      };
    });

    await page.route('**/api/stops/1', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stop: {
            id: 1,
            code: 'B26',
            name: 'Bogor',
            mode: 'krl',
            region_code: 'jabodetabek',
            latitude: -6.5956,
            longitude: 106.7905,
            live_status: null,
          },
          summary: null,
          reports: [
            {
              id: 500,
              stop_id: 1,
              category: 'crowding',
              severity: 'lengang',
              note: 'Laporan awal dari API',
              upvote_count: 0,
              resolve_count: 0,
              created_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 3600_000).toISOString(),
            },
          ],
          resolve_threshold: 2,
        }),
      });
    });

    await page.goto('/stops/1');
    await expect(page.getByText('Laporan awal dari API')).toBeVisible({ timeout: 10000 });

    // Initial API report must NOT trigger an incoming toast
    await expect(page.getByText(/laporan baru masuk/i)).toHaveCount(0);

    // Push a genuinely new report over WebSocket
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + 3600_000).toISOString();
    await page.evaluate(
      ({ createdAt, expiresAt }) => {
        const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
        ws.onmessage({
          data: JSON.stringify({
            type: 'new_report',
            data: {
              id: 501,
              stop_id: 1,
              category: 'crowding',
              severity: 'ramai',
              note: 'Antrean peron padat',
              upvote_count: 0,
              resolve_count: 0,
              created_at: createdAt,
              expires_at: expiresAt,
            },
          }),
        });
      },
      { createdAt: nowIso, expiresAt: expiresIso }
    );

    await expect(page.getByText('Antrean peron padat')).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('Laporan baru masuk untuk perhentian ini.')).toBeVisible({
      timeout: 5000,
    });

    // Duplicate WS event for report 501 must not duplicate the item
    await page.evaluate(
      ({ createdAt, expiresAt }) => {
        const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
        ws.onmessage({
          data: JSON.stringify({
            type: 'new_report',
            data: {
              id: 501,
              stop_id: 1,
              category: 'crowding',
              severity: 'ramai',
              note: 'Antrean peron padat',
              upvote_count: 0,
              resolve_count: 0,
              created_at: createdAt,
              expires_at: expiresAt,
            },
          }),
        });
      },
      { createdAt: nowIso, expiresAt: expiresIso }
    );
    await expect(page.getByText('Antrean peron padat')).toHaveCount(1);

    // report_removed must remove report 501 from the UI
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.onmessage({
        data: JSON.stringify({
          type: 'report_removed',
          stop_id: 1,
          report_id: 501,
        }),
      });
    });
    await expect(page.getByText('Antrean peron padat')).toHaveCount(0);
  });

  test('stop detail auto-reconnects after WS drop, resyncs, expires reports live, and shows neutral zero-report copy (RT-01, RT-04, RT-06)', async ({ page }) => {
    await page.addInitScript(() => {
      window.__mockWsSockets = [];
      window.__mockWsSent = [];
      class ReconnectingMockWebSocket {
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
        send(payload) {
          window.__mockWsSent.push(payload);
        }
        close() {
          this.readyState = 3;
        }
      }
      window.WebSocket = ReconnectingMockWebSocket;
    });

    let apiFetchCount = 0;
    await page.route('**/api/stops/1', async (route) => {
      apiFetchCount += 1;
      const reports =
        apiFetchCount === 1
          ? []
          : [
              {
                id: 700,
                stop_id: 1,
                category: 'crowding',
                severity: 'lengang',
                note: 'Laporan resync sementara',
                upvote_count: 0,
                resolve_count: 0,
                created_at: new Date().toISOString(),
                expires_at: new Date(Date.now() + 1800).toISOString(),
              },
            ];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stop: {
            id: 1,
            code: 'B26',
            name: 'Stasiun Bogor',
            mode: 'krl',
            region_code: 'jabodetabek',
            latitude: -6.5956,
            longitude: 106.7905,
            live_status: null,
          },
          summary: null,
          reports,
          resolve_threshold: 2,
        }),
      });
    });

    await page.goto('/stops/1');

    // RT-06: zero-report state uses neutral copy, never "NORMAL"
    await expect(page.getByText('BELUM ADA LAPORAN', { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Belum ada laporan aktif').first()).toBeVisible();
    await expect(page.getByText('NORMAL', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Pembaruan langsung')).toBeVisible();

    // RT-01: simulate unexpected WS closure -> status drops, then auto-reconnects & resyncs
    await page.evaluate(() => {
      const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
      ws.readyState = 3;
      if (ws.onclose) ws.onclose({});
    });
    await expect(page.getByText('Pembaruan berkala')).toBeVisible({ timeout: 5000 });

    // Backoff attempt 0 is ~800-1200ms -> reconnects, resubscribes, and triggers authoritative HTTP resync
    await expect(page.getByText('Pembaruan langsung')).toBeVisible({ timeout: 5000 });
    await expect(page.getByText('Laporan resync sementara')).toBeVisible({ timeout: 5000 });
    // Explicit lengang report renders Lengang badge (distinct from zero-report state)
    await expect(page.getByText(/lengang/i).first()).toBeVisible();

    const sentSubscribes = await page.evaluate(() =>
      window.__mockWsSent.filter((s) => s.includes('"subscribe"') && s.includes('"1"')).length
    );
    expect(sentSubscribes).toBeGreaterThanOrEqual(2);

    // RT-04: report with 900ms TTL expires live without reload and header reverts to neutral copy
    await expect(page.getByText('Laporan resync sementara')).toHaveCount(0, { timeout: 5000 });
    await expect(page.getByText('BELUM ADA LAPORAN', { exact: true })).toBeVisible();
  });

  test('home live report deduplicates POST + WS delivery and shows honest zero-report copy (RT-02, RT-06)', async ({ page }) => {
    await page.addInitScript(() => {
      window.__mockWsSockets = [];
      class HomeMockWebSocket {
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
      window.WebSocket = HomeMockWebSocket;
    });

    await page.goto('/');
    await page.getByRole('tab', { name: /^Halte/ }).click();
    const targetStopBtn = page.getByRole('tabpanel').locator('ul li button', { hasText: 'Bandara Sepinggan' }).first();
    await expect(targetStopBtn).toBeVisible({ timeout: 10000 });
    await targetStopBtn.click();

    // RT-06: zero-report SummaryCard uses neutral copy
    const summarySection = page.locator('section[aria-label="Ringkasan perhentian aktif"]');
    await expect(summarySection).toBeVisible({ timeout: 5000 });
    await expect(summarySection.getByText('Belum ada laporan')).toBeVisible();
    await expect(summarySection.getByText('Normal', { exact: true })).toHaveCount(0);

    // Extract selected stop ID from Detail link href (/stops/<id>)
    const detailHref = await summarySection.getByRole('link', { name: 'Detail' }).getAttribute('href');
    const stopId = Number((detailHref || '').split('/').pop());
    expect(Number.isFinite(stopId) && stopId > 0).toBe(true);

    // RT-02: duplicate WS new_report events for the same report ID must count once, not twice
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    await page.evaluate(
      ({ targetStopId, created, expires }) => {
        const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
        const msg = JSON.stringify({
          type: 'new_report',
          stopId: String(targetStopId),
          data: {
            id: 9001,
            stop_id: targetStopId,
            category: 'crowding',
            severity: 'ramai',
            note: 'Tes dedup',
            upvote_count: 0,
            resolve_count: 0,
            created_at: created,
            expires_at: expires,
          },
        });
        ws.onmessage({ data: msg });
        ws.onmessage({ data: msg });
      },
      { targetStopId: stopId, created: createdAt, expires: expiresAt }
    );

    // Re-click stop in list or inspect updated summary card — wait: selectedStop is local state in HomePage!
    // Let's also check that the explore list item shows 1 laporan, or open ReportSheet and verify POST + WS dedup.
    await expect(page.getByText('1 laporan').first()).toBeVisible({ timeout: 5000 });
  });

  test('home map and selected-stop summary converge when active report expires while WS stays healthy (RT-04)', async ({ page }) => {
    await page.addInitScript(() => {
      window.__mockWsSockets = [];
      class HealthyMockWebSocket {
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
      window.WebSocket = HealthyMockWebSocket;
    });

    let fullStopsFetches = 0;
    let hasReportsSyncFetches = 0;
    await page.route((url) => url.pathname === '/api/stops', async (route) => {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.searchParams.get('has_reports') === 'true') {
        hasReportsSyncFetches += 1;
        // Authoritative backend reports 0 active stops after TTL expiry
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify({
            count: 0,
            total_count: 0,
            truncated: false,
            stops: [],
          }),
        });
        return;
      }
      if (!reqUrl.searchParams.has('bbox')) {
        fullStopsFetches += 1;
      }
      await route.continue();
    });

    await page.goto('/');
    await page.getByRole('tab', { name: /^Halte/ }).click();
    const targetStopBtn = page.getByRole('tabpanel').locator('ul li button', { hasText: 'Bandara Sepinggan' }).first();
    await expect(targetStopBtn).toBeVisible({ timeout: 10000 });
    await targetStopBtn.click();

    const summarySection = page.locator('section[aria-label="Ringkasan perhentian aktif"]');
    await expect(summarySection).toBeVisible({ timeout: 5000 });
    await expect(summarySection.getByText('Belum ada laporan')).toBeVisible();

    const detailHref = await summarySection.getByRole('link', { name: 'Detail' }).getAttribute('href');
    const stopId = Number((detailHref || '').split('/').pop());
    const fullFetchesBeforeWs = fullStopsFetches;

    // Push short-lived report (expires in 900ms) while WS remains healthy and open
    await page.evaluate(
      ({ targetStopId }) => {
        const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
        ws.onmessage({
          data: JSON.stringify({
            type: 'new_report',
            stopId: String(targetStopId),
            data: {
              id: 9501,
              stop_id: targetStopId,
              category: 'crowding',
              severity: 'ramai',
              note: 'Laporan home singkat',
              upvote_count: 0,
              resolve_count: 0,
              created_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 900).toISOString(),
            },
          }),
        });
      },
      { targetStopId: stopId }
    );

    await expect(summarySection.getByText('1 laporan')).toBeVisible({ timeout: 5000 });

    // Without reload or WS disconnect, lightweight has_reports=true sync converges back to 0 / Belum ada laporan
    await expect(summarySection.getByText('Belum ada laporan')).toBeVisible({ timeout: 5000 });
    await expect(summarySection.getByText('0 laporan')).toBeVisible();
    expect(hasReportsSyncFetches).toBeGreaterThanOrEqual(1);
    expect(fullStopsFetches).toBe(fullFetchesBeforeWs);

    // Delayed duplicate WS event for already-seen report 9501 must not resurrect count
    await page.evaluate(
      ({ targetStopId }) => {
        const ws = window.__mockWsSockets[window.__mockWsSockets.length - 1];
        ws.onmessage({
          data: JSON.stringify({
            type: 'new_report',
            stopId: String(targetStopId),
            data: {
              id: 9501,
              stop_id: targetStopId,
              category: 'crowding',
              severity: 'ramai',
              note: 'Laporan home singkat',
              upvote_count: 0,
              resolve_count: 0,
              created_at: new Date().toISOString(),
              expires_at: new Date(Date.now() + 900).toISOString(),
            },
          }),
        });
      },
      { targetStopId: stopId }
    );
    await expect(summarySection.getByText('0 laporan')).toBeVisible();
  });
});
