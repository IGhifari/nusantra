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
});
